const { createAdapter } = require('@socket.io/redis-adapter');
const config = require('../config/env');
const redisClient = require('../config/redis');
const redisService = require('../services/redisService');
const authService = require('../services/auth/authService');
const User = require('../models/User');
const Conversation = require('../models/Conversation');
const chatService = require('../services/chatService');
const pushService = require('../services/pushService');
const { registerCallHandlers, handleCallDisconnect } = require('./callSocket');
const logger = require('../utils/logger');

const Message = require('../models/Message');

// In-memory active sockets map: userId -> Set of socket IDs
const onlineUserSockets = new Map();

// Clustered Redis presence helpers
const trackUserPresenceConnect = async (userId) => {
  if (redisClient && redisClient.status === 'ready') {
    try {
      await redisClient.sadd('presence:online_users', userId);
      await redisClient.incr(`presence:sockets:${userId}`);
    } catch (e) {
      // non-blocking
    }
  }
};

const trackUserPresenceDisconnect = async (userId) => {
  if (redisClient && redisClient.status === 'ready') {
    try {
      const remaining = await redisClient.decr(`presence:sockets:${userId}`);
      if (remaining <= 0) {
        await redisClient.srem('presence:online_users', userId);
        await redisClient.del(`presence:sockets:${userId}`);
        return true;
      }
      return false;
    } catch (e) {
      // non-blocking
    }
  }
  return true;
};

const getGlobalOnlineUsers = async () => {
  const localList = Array.from(onlineUserSockets.keys());
  if (redisClient && redisClient.status === 'ready') {
    try {
      const redisList = await redisClient.smembers('presence:online_users');
      return Array.from(new Set([...localList, ...(redisList || [])]));
    } catch (e) {
      // fallback to local
    }
  }
  return localList;
};

// Per-user rate limiting map: userId -> [timestamp]
const userMessageRateMap = new Map();

// Malformed payload counter map: socketId -> count
const socketViolationMap = new Map();

const isRateLimited = (userId) => {
  const now = Date.now();
  const windowMs = 5000;
  const maxMessages = 20; // Max 20 messages per 5 seconds

  let timestamps = userMessageRateMap.get(userId) || [];
  timestamps = timestamps.filter((t) => now - t < windowMs);

  if (timestamps.length >= maxMessages) {
    return true;
  }

  timestamps.push(now);
  userMessageRateMap.set(userId, timestamps);
  return false;
};

const recordViolation = (socket) => {
  const count = (socketViolationMap.get(socket.id) || 0) + 1;
  socketViolationMap.set(socket.id, count);
  if (count >= 5) {
    logger.warn({ socketId: socket.id }, 'Disconnecting socket due to repeated malformed payloads');
    socket.emit('error', { message: 'Repeated malformed payloads detected. Disconnecting.' });
    socket.disconnect(true);
  }
};

let ioInstance = null;

const initSocketIO = (io) => {
  ioInstance = io;
  // Attach Redis adapter if Redis is connected
  if (redisClient && redisClient.status === 'ready') {
    try {
      const pubClient = redisClient;
      const subClient = pubClient.duplicate();
      io.adapter(createAdapter(pubClient, subClient));
      logger.info('Socket.IO Redis adapter enabled for horizontal clustering');
    } catch (err) {
      logger.warn({ err: err.message }, 'Failed to attach Redis adapter. Running in memory mode.');
    }
  }

  // Socket Authentication Middleware
  io.use(async (socket, next) => {
    try {
      let token = socket.handshake.auth?.token;

      // Extract from Authorization header
      if (!token && socket.handshake.headers.authorization) {
        const parts = socket.handshake.headers.authorization.split(' ');
        if (parts.length === 2 && parts[0] === 'Bearer') {
          token = parts[1];
        }
      }

      // Extract from Cookie header (access token cookie only; never accept refresh tokens)
      if (!token && socket.handshake.headers.cookie) {
        const cookieHeader = socket.handshake.headers.cookie;
        const match = cookieHeader.match(/(?:^|;\s*)token=([^;]+)/);
        if (match) token = match[1];
      }

      if (!token) {
        return next(new Error('Authentication required for socket connection.'));
      }

      const decoded = authService.verifyAccessToken(token);
      const isRevoked = await redisService.isTokenBlacklisted(token);
      if (isRevoked) {
        return next(new Error('Session has been revoked. Please log in again.'));
      }

      const userIdFromToken = decoded.id || decoded.userId;
      const user = await User.findById(userIdFromToken)
        .select('_id name username avatar isOnline lastSeen privacy pushSettings')
        .lean();

      if (!user) {
        return next(new Error('User not found.'));
      }

      socket.user = user;
      socket.sessionId = decoded.sid || null;
      next();
    } catch (err) {
      logger.warn({ err: err.message }, 'Socket.IO authentication failed');
      next(new Error('Invalid authorization token.'));
    }
  });

  io.on('connection', async (socket) => {
    const userId = socket.user._id.toString();
    logger.info({ userId, socketId: socket.id }, 'Socket connected');

    // Track active connection
    if (!onlineUserSockets.has(userId)) {
      onlineUserSockets.set(userId, new Set());
    }
    onlineUserSockets.get(userId).add(socket.id);
    await trackUserPresenceConnect(userId);

    // 1. Join personal room "user:<id>" and session room "session:<sid>"
    socket.join(`user:${userId}`);
    if (socket.sessionId) {
      socket.join(`session:${socket.sessionId}`);
    }

    // 2. Join all user conversation rooms "conv:<id>"
    try {
      const userConvs = await Conversation.find({ 'members.user': userId }).select('_id');
      userConvs.forEach((c) => {
        socket.join(`conv:${c._id}`);
      });
    } catch (e) {
      logger.error({ err: e.message }, 'Failed to join user conversation rooms');
    }

    // 3. Mark user online & broadcast presence
    try {
      const lastSeen = new Date();
      await User.findByIdAndUpdate(userId, { isOnline: true, lastSeen });
      const shouldBroadcast = socket.user.privacy?.lastSeen !== 'nobody';
      if (shouldBroadcast) {
        socket.broadcast.emit('presence:update', { userId, isOnline: true, lastSeen });
      }
    } catch (e) {
      logger.error({ err: e.message }, 'Failed to update online status');
    }

    // Heartbeat to keep presence active
    socket.on('presence:heartbeat', async () => {
      try {
        const lastSeen = new Date();
        await User.findByIdAndUpdate(userId, { isOnline: true, lastSeen });
      } catch (e) {
        // silent
      }
    });

    // Send global online users list to connecting client
    getGlobalOnlineUsers().then((onlineList) => {
      socket.emit('users:online_list', onlineList);
    }).catch(() => {
      socket.emit('users:online_list', Array.from(onlineUserSockets.keys()));
    });

    // Register Call & WebRTC signaling handlers
    registerCallHandlers(io, socket, { onlineUserSockets });

    // -------------------------------------------------------------------------
    // Event: messages:sync (Offline message synchronization)
    // -------------------------------------------------------------------------
    socket.on('messages:sync', async ({ conversationId, since, lastMessageId } = {}, ack) => {
      try {
        if (!conversationId) {
          if (ack) ack({ success: false, message: 'conversationId required' });
          return;
        }
        const isMember = await chatService.isMember(conversationId, userId);
        if (!isMember) {
          if (ack) ack({ success: false, message: 'Access denied' });
          return;
        }

        const query = {
          $or: [{ conversation: conversationId }, { chatId: conversationId }],
          deletedForEveryone: { $ne: true },
          deletedFor: { $ne: userId }
        };

        if (since) {
          query.createdAt = { $gt: new Date(since) };
        } else if (lastMessageId) {
          query._id = { $gt: lastMessageId };
        }

        const missedMessages = await Message.find(query)
          .sort({ createdAt: 1 })
          .limit(100)
          .populate('sender', '_id name username avatar')
          .populate('replyTo', '_id sender text type media')
          .lean();

        if (ack) ack({ success: true, messages: missedMessages });
      } catch (err) {
        if (ack) ack({ success: false, message: err.message });
      }
    });

    // -------------------------------------------------------------------------
    // Event: conversation:join & chat:join
    // -------------------------------------------------------------------------
    socket.on('conversation:join', async ({ conversationId } = {}) => {
      try {
        if (!conversationId) return;
        const isMember = await chatService.isMember(conversationId, userId);
        if (isMember) {
          socket.join(`conv:${conversationId}`);
        }
      } catch (e) {
        // silent
      }
    });

    socket.on('chat:join', async ({ conversationId } = {}) => {
      try {
        if (!conversationId) return;
        const isMember = await chatService.isMember(conversationId, userId);
        if (isMember) {
          socket.join(`conv:${conversationId}`);
        }
      } catch (e) {
        // silent
      }
    });

    // -------------------------------------------------------------------------
    // Event: message:send
    // -------------------------------------------------------------------------
    socket.on('message:send', async (payload, ack) => {
      try {
        if (!payload || typeof payload !== 'object' || !payload.conversationId) {
          recordViolation(socket);
          if (ack) ack({ success: false, message: 'Invalid message payload' });
          return;
        }

        if (isRateLimited(userId)) {
          if (ack) ack({ success: false, message: 'Message rate limit exceeded. Slow down.' });
          return;
        }

        const message = await chatService.sendMessage(userId, payload);

        // Broadcast to conversation room
        io.to(`conv:${payload.conversationId}`).emit('message:new', message);

        // Check if recipient is online in direct chats and auto-mark delivered, else trigger Web Push
        const conv = await Conversation.findById(payload.conversationId).lean();
        if (conv) {
          conv.members.forEach((m) => {
            const memberIdStr = String(m.user);

            // Ensure active sockets of conversation members are joined to the room
            const memberSockets = onlineUserSockets.get(memberIdStr);
            if (memberSockets) {
              memberSockets.forEach((sId) => {
                const s = io.sockets.sockets.get(sId);
                if (s && !s.rooms.has(`conv:${conv._id}`)) {
                  s.join(`conv:${conv._id}`);
                }
              });
            }

            // Notify user's personal room for conversation list update (for ALL members including sender)
            io.to(`user:${memberIdStr}`).emit('conversation:updated', {
              conversationId: conv._id,
              lastMessage: message
            });

            if (memberIdStr !== userId) {
              // Direct emit to recipient personal room ensures delivery across all active tabs/views
              io.to(`user:${memberIdStr}`).emit('message:new', message);

              // If recipient online, mark delivered
              if (onlineUserSockets.has(memberIdStr)) {
                chatService.markDelivered(memberIdStr, conv._id, message._id);
                io.to(`conv:${conv._id}`).emit('message:status', {
                  conversationId: conv._id,
                  messageId: message._id,
                  status: 'delivered',
                  userId: memberIdStr
                });
              } else {
                // Trigger Web Push notification for offline user
                pushService.sendChatMessagePush({
                  recipientId: memberIdStr,
                  sender: socket.user,
                  conversation: conv,
                  message,
                  isOnline: false
                }).catch((e) => logger.debug({ err: e.message }, 'Push trigger note'));
              }
            }
          });
        }

        if (ack) ack({ success: true, message });

        // Trigger @ai mention processing if message starts with @ai
        if (payload.text && payload.text.trim().toLowerCase().startsWith('@ai')) {
          chatService.handleAiMention(io, payload.conversationId, message, userId);
        }
      } catch (err) {
        logger.error({ err: err.message }, 'Socket message:send error');
        if (ack) ack({ success: false, message: err.message });
      }
    });

    // -------------------------------------------------------------------------
    // Event: message:delivered
    // -------------------------------------------------------------------------
    socket.on('message:delivered', async ({ conversationId, messageId } = {}) => {
      try {
        if (!conversationId || !messageId) return;
        await chatService.markDelivered(userId, conversationId, messageId);
        socket.to(`conv:${conversationId}`).emit('message:status', {
          conversationId,
          messageId,
          status: 'delivered',
          userId
        });
      } catch (err) {
        logger.warn({ err: err.message }, 'Socket message:delivered error');
      }
    });

    // -------------------------------------------------------------------------
    // Event: message:read
    // -------------------------------------------------------------------------
    socket.on('message:read', async ({ conversationId, upToMessageId } = {}) => {
      try {
        if (!conversationId) return;
        await chatService.markRead(userId, conversationId, upToMessageId);

        // Check user read receipt privacy
        const userDoc = await User.findById(userId).select('privacy privacySettings').lean();
        const allowsReceipts =
          userDoc?.privacy?.readReceipts ?? userDoc?.privacySettings?.readReceipts ?? true;

        if (allowsReceipts) {
          socket.to(`conv:${conversationId}`).emit('message:status', {
            conversationId,
            upToMessageId,
            status: 'read',
            userId
          });
        }
      } catch (err) {
        logger.warn({ err: err.message }, 'Socket message:read error');
      }
    });

    // -------------------------------------------------------------------------
    // Event: typing:start & typing:stop (Volatile emits)
    // -------------------------------------------------------------------------
    const isAuthorizedConversationMember = async (conversationId) => {
      if (!conversationId) return false;
      const convIdStr = String(conversationId);
      if (socket.rooms.has(`conv:${convIdStr}`)) return true;
      return chatService.isMember(convIdStr, userId);
    };

    socket.on('typing:start', async ({ conversationId } = {}) => {
      try {
        if (!conversationId) return;
        if (!(await isAuthorizedConversationMember(conversationId))) {
          recordViolation(socket);
          return;
        }
        socket.to(`conv:${conversationId}`).volatile.emit('typing', {
          conversationId,
          userId,
          userName: socket.user.name || socket.user.username,
          isTyping: true
        });
      } catch (err) {
        logger.warn({ err: err.message }, 'Socket typing:start error');
      }
    });

    socket.on('typing:stop', async ({ conversationId } = {}) => {
      try {
        if (!conversationId) return;
        if (!(await isAuthorizedConversationMember(conversationId))) {
          recordViolation(socket);
          return;
        }
        socket.to(`conv:${conversationId}`).volatile.emit('typing', {
          conversationId,
          userId,
          isTyping: false
        });
      } catch (err) {
        logger.warn({ err: err.message }, 'Socket typing:stop error');
      }
    });

    // -------------------------------------------------------------------------
    // Event: message:edit
    // -------------------------------------------------------------------------
    socket.on('message:edit', async ({ messageId, text } = {}, ack) => {
      try {
        if (!messageId || !text) {
          recordViolation(socket);
          if (ack) ack({ success: false, message: 'Invalid edit payload' });
          return;
        }
        const updated = await chatService.editMessage(userId, messageId, text);
        const targetConvId = String(updated.conversation?._id || updated.conversation);
        io.to(`conv:${targetConvId}`).emit('message:updated', updated);
        if (ack) ack({ success: true, message: updated });
      } catch (err) {
        if (ack) ack({ success: false, message: err.message });
      }
    });

    // -------------------------------------------------------------------------
    // Event: message:delete
    // -------------------------------------------------------------------------
    socket.on('message:delete', async ({ messageId, scope } = {}, ack) => {
      try {
        if (!messageId) {
          recordViolation(socket);
          if (ack) ack({ success: false, message: 'Invalid delete payload' });
          return;
        }
        const result = await chatService.deleteMessage(userId, messageId, scope);
        if (scope === 'everyone') {
          const targetConvId = String(result.conversationId);
          io.to(`conv:${targetConvId}`).emit('message:deleted', {
            conversationId: targetConvId,
            messageId
          });
        }
        if (ack) ack({ success: true, result });
      } catch (err) {
        if (ack) ack({ success: false, message: err.message });
      }
    });

    // -------------------------------------------------------------------------
    // Event: message:react
    // -------------------------------------------------------------------------
    socket.on('message:react', async ({ messageId, emoji } = {}, ack) => {
      try {
        if (!messageId || !emoji) {
          recordViolation(socket);
          if (ack) ack({ success: false, message: 'Invalid reaction payload' });
          return;
        }
        const updated = await chatService.reactToMessage(userId, messageId, emoji);
        const targetConvId = String(updated.conversation?._id || updated.conversation);
        io.to(`conv:${targetConvId}`).emit('message:updated', updated);
        if (ack) ack({ success: true, message: updated });
      } catch (err) {
        if (ack) ack({ success: false, message: err.message });
      }
    });

    // -------------------------------------------------------------------------
    // Disconnect
    // -------------------------------------------------------------------------
    socket.on('disconnect', async () => {
      socketViolationMap.delete(socket.id);
      const userSockets = onlineUserSockets.get(userId);
      if (userSockets) {
        userSockets.delete(socket.id);
        if (userSockets.size === 0) {
          onlineUserSockets.delete(userId);
        }
      }

      const isCompletelyOffline = await trackUserPresenceDisconnect(userId);
      if (isCompletelyOffline && (!userSockets || userSockets.size === 0)) {
        const lastSeen = new Date();
        await User.findByIdAndUpdate(userId, { isOnline: false, lastSeen });

        // Start 15s grace period for any active call
        handleCallDisconnect(io, userId);

        const shouldBroadcast = socket.user.privacy?.lastSeen !== 'nobody';
        if (shouldBroadcast) {
          io.emit('presence:update', { userId, isOnline: false, lastSeen });
        }
      }
      logger.info({ userId, socketId: socket.id }, 'Socket disconnected');
    });
  });

  return io;
};

/**
 * Immediately revoke a user's active sockets from a conversation room
 * (e.g. after group removal or leave). Works across Redis adapter clusters.
 */
const revokeUserFromConversationRoom = (userId, conversationId) => {
  if (!ioInstance || !userId || !conversationId) return;
  const userRoom = `user:${String(userId)}`;
  const convRoom = `conv:${String(conversationId)}`;
  try {
    if (typeof ioInstance.in === 'function') {
      ioInstance.in(userRoom).socketsLeave(convRoom);
    }
    if (typeof ioInstance.to === 'function') {
      ioInstance.to(userRoom).emit('conversation:removed', {
        conversationId: String(conversationId)
      });
    }
  } catch (err) {
    logger.warn({ err: err.message, userId, conversationId }, 'Failed to revoke user from socket conversation room');
  }
};

/**
 * Immediately disconnect active sockets for a single session (if sessionId given)
 * or all sessions of a user (logoutAll / password reset).
 */
const revokeUserSessionSockets = (userId, sessionId = null) => {
  if (!ioInstance || !userId) return;
  const targetRoom = sessionId ? `session:${String(sessionId)}` : `user:${String(userId)}`;
  try {
    if (typeof ioInstance.to === 'function') {
      ioInstance.to(targetRoom).emit('session:revoked', {
        reason: 'Your session has been revoked. Please log in again.'
      });
    }
    if (typeof ioInstance.in === 'function') {
      ioInstance.in(targetRoom).disconnectSockets(true);
    }
  } catch (err) {
    logger.warn({ err: err.message, userId, sessionId }, 'Failed to revoke socket session');
  }
};

module.exports = {
  initSocketIO,
  getIO: () => ioInstance,
  revokeUserFromConversationRoom,
  revokeUserSessionSockets,
  onlineUserSockets,
  trackUserPresenceConnect,
  trackUserPresenceDisconnect,
  getGlobalOnlineUsers
};
