/**
 * Flash Chat - Phase 1 Security Regression Tests (FC-01..FC-05, FC-10)
 */

const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');

const config = require('../config/env');
const { getAllowedOrigins, isOriginAllowed } = require('../config/cors');
const authService = require('../services/auth/authService');
const chatService = require('../services/chatService');
const Conversation = require('../models/Conversation');
const Message = require('../models/Message');
const User = require('../models/User');
const { initSocketIO, revokeUserFromConversationRoom } = require('../sockets/socketHandler');
const Block = require('../models/Block');

let passed = 0;
let failed = 0;

async function runTest(name, fn) {
  try {
    await fn();
    console.log(`  \x1b[32m✔\x1b[0m ${name}`);
    passed++;
  } catch (err) {
    console.error(`  \x1b[31m✖\x1b[0m ${name}`);
    console.error(`    \x1b[31m${err.stack || err.message}\x1b[0m`);
    failed++;
  }
}

async function main() {
  console.log('\n===================================================================');
  console.log('🛡️  FLASH CHAT PHASE 1 SECURITY REGRESSION SUITE');
  console.log('===================================================================\n');

  const userA = new mongoose.Types.ObjectId().toString();
  const userB = new mongoose.Types.ObjectId().toString();
  const convId = new mongoose.Types.ObjectId().toString();
  const realConvId = new mongoose.Types.ObjectId().toString();
  const spoofedConvId = new mongoose.Types.ObjectId().toString();
  const msgId = new mongoose.Types.ObjectId().toString();

  // Save originals to restore cleanly
  const origConvFindOne = Conversation.findOne;
  const origConvFind = Conversation.find;
  const origMsgFindById = Message.findById;
  const origMsgFindOne = Message.findOne;
  const origMsgCreate = Message.create;
  const origUserFindById = User.findById;
  const origUserFindByIdAndUpdate = User.findByIdAndUpdate;
  const origUserFind = User.find;

  try {
    // -----------------------------------------------------------------
    // FC-01: Conversation membership checks on message actions
    // -----------------------------------------------------------------
    console.log('[FC-01] Conversation & Message Access Control');

    Conversation.findOne = (query) => ({
      select: async () => {
        const qConv = String(query._id?.$eq || query._id);
        const qUser = String(query['members.user']?.$eq || query['members.user']);
        if (qConv === convId && qUser === userA) return { _id: convId };
        return null;
      }
    });

    Message.findById = async (id) => {
      if (String(id) !== msgId) return null;
      return {
        _id: msgId,
        conversation: convId,
        sender: userA,
        text: 'hello',
        createdAt: new Date(),
        reactions: [],
        starredBy: [],
        deletedFor: [],
        save: async () => {}
      };
    };

    await runTest('Non-member is rejected in markDelivered, markRead, editMessage, deleteMessage, reactToMessage, toggleStar', async () => {
      await assert.rejects(() => chatService.markDelivered(userB, convId, msgId), /not a member/i);
      await assert.rejects(() => chatService.markRead(userB, convId, msgId), /not a member/i);
      await assert.rejects(() => chatService.editMessage(userB, msgId, 'hijack'), /not a member/i);
      await assert.rejects(() => chatService.deleteMessage(userB, msgId, 'me'), /not a member/i);
      await assert.rejects(() => chatService.reactToMessage(userB, msgId, '🔥'), /not a member/i);
      await assert.rejects(() => chatService.toggleStar(userB, msgId), /not a member/i);
    });

    // -----------------------------------------------------------------
    // FC-03: Backup restoration integrity
    // -----------------------------------------------------------------
    console.log('\n[FC-03] Backup Restoration Integrity');

    Message.findOne = async () => null;
    Message.create = async (doc) => doc;

    await runTest('restoreChatBackup rejects unverified messages attributed to another sender', async () => {
      await assert.rejects(
        () =>
          chatService.restoreChatBackup(userA, {
            conversationId: convId,
            messages: [
              {
                _id: new mongoose.Types.ObjectId().toString(),
                sender: { _id: userB },
                text: 'forged message',
                createdAt: new Date().toISOString()
              }
            ]
          }),
        /another sender/i
      );
    });

    await runTest('restoreChatBackup enforces max message limit (5000)', async () => {
      const oversized = Array.from({ length: 5001 }, () => ({ text: 'x' }));
      await assert.rejects(
        () => chatService.restoreChatBackup(userA, { conversationId: convId, messages: oversized }),
        /maximum allowed message limit/i
      );
    });

    // -----------------------------------------------------------------
    // FC-04: Socket.IO access-token-only authentication
    // -----------------------------------------------------------------
    console.log('\n[FC-04] Socket.IO Authentication');

    await runTest('authService tags access and refresh tokens with distinct types', async () => {
      const access = jwt.decode(authService.generateAccessToken(userA));
      const refresh = jwt.decode(authService.generateRefreshToken(userA));
      assert.strictEqual(access.type, 'access');
      assert.strictEqual(refresh.type, 'refresh');
    });

    await runTest('Socket middleware rejects refreshToken cookies and refresh tokens, accepts access token', async () => {
      let authMw = null;
      let connectionHandler = null;
      const emitted = [];

      const fakeIo = {
        use: (fn) => { authMw = fn; },
        on: (ev, fn) => { if (ev === 'connection') connectionHandler = fn; },
        to: (room) => ({
          emit: (event, payload) => emitted.push({ room, event, payload })
        })
      };

      User.findById = () => ({
        select: () => ({
          lean: async () => ({ _id: userA, name: 'User A', username: 'usera', privacy: {} })
        })
      });

      initSocketIO(fakeIo);
      assert.ok(typeof authMw === 'function');
      assert.ok(typeof connectionHandler === 'function');

      const refreshTok = authService.generateRefreshToken(userA);
      const accessTok = authService.generateAccessToken(userA);

      // 1. Refresh token in cookie only -> rejected
      await new Promise((resolve) => {
        authMw({ handshake: { auth: {}, headers: { cookie: `refreshToken=${refreshTok}` } } }, (err) => {
          assert.ok(err instanceof Error);
          resolve();
        });
      });

      // 2. Refresh token in auth.token -> rejected
      await new Promise((resolve) => {
        authMw({ handshake: { auth: { token: refreshTok }, headers: {} } }, (err) => {
          assert.ok(err instanceof Error);
          resolve();
        });
      });

      // 3. Valid access token -> accepted
      await new Promise((resolve, reject) => {
        const sock = { handshake: { auth: { token: accessTok }, headers: {} } };
        authMw(sock, (err) => {
          if (err) return reject(err);
          assert.strictEqual(String(sock.user._id), userA);
          resolve();
        });
      });

      // -----------------------------------------------------------------
      // FC-02: Socket broadcast destination derived from authoritative record
      // -----------------------------------------------------------------
      console.log('\n[FC-02] Socket.IO Broadcast Authorization');

      const handlers = {};
      const fakeSocket = {
        id: 'sock-1',
        user: { _id: userA, name: 'User A', username: 'usera', privacy: {} },
        rooms: new Set([`conv:${realConvId}`]),
        join: () => {},
        emit: () => {},
        on: (ev, fn) => { handlers[ev] = fn; },
        to: (room) => ({
          volatile: { emit: (event, payload) => emitted.push({ room, event, payload }) },
          emit: (event, payload) => emitted.push({ room, event, payload })
        }),
        broadcast: { emit: () => {} }
      };

      Conversation.find = () => ({ select: () => ({ lean: async () => [] }) });
      User.findByIdAndUpdate = async () => ({});
      User.find = () => ({ select: () => ({ lean: async () => [] }) });

      // Stub chatService methods for this socket test
      const origGetUserConvs = chatService.getUserConversations;
      const origEditMsg = chatService.editMessage;
      const origDeleteMsg = chatService.deleteMessage;
      const origReactMsg = chatService.reactToMessage;
      const origIsMember = chatService.isMember;

      chatService.getUserConversations = async () => [];
      chatService.isMember = async (cId) => String(cId) === realConvId;
      chatService.editMessage = async () => ({ _id: msgId, conversation: realConvId, text: 'edited' });
      chatService.deleteMessage = async () => ({ messageId: msgId, conversationId: realConvId, scope: 'everyone' });
      chatService.reactToMessage = async () => ({ _id: msgId, conversation: realConvId, reactions: [] });

      try {
        await connectionHandler(fakeSocket);

        // typing:start to non-member room should NOT emit
        emitted.length = 0;
        await handlers['typing:start']({ conversationId: spoofedConvId });
        assert.strictEqual(emitted.length, 0);

        // message:edit with spoofed conversationId must emit to realConvId
        emitted.length = 0;
        await handlers['message:edit']({ conversationId: spoofedConvId, messageId: msgId, text: 'edited' });
        assert.strictEqual(emitted.length, 1);
        assert.strictEqual(emitted[0].room, `conv:${realConvId}`);

        // message:delete with spoofed conversationId must emit to realConvId
        emitted.length = 0;
        await handlers['message:delete']({ conversationId: spoofedConvId, messageId: msgId, scope: 'everyone' });
        assert.strictEqual(emitted.length, 1);
        assert.strictEqual(emitted[0].room, `conv:${realConvId}`);
        assert.strictEqual(emitted[0].payload.conversationId, realConvId);

        // message:react with spoofed conversationId must emit to realConvId
        emitted.length = 0;
        await handlers['message:react']({ conversationId: spoofedConvId, messageId: msgId, emoji: '👍' });
        assert.strictEqual(emitted.length, 1);
        assert.strictEqual(emitted[0].room, `conv:${realConvId}`);
      } finally {
        chatService.getUserConversations = origGetUserConvs;
        chatService.editMessage = origEditMsg;
        chatService.deleteMessage = origDeleteMsg;
        chatService.reactToMessage = origReactMsg;
        chatService.isMember = origIsMember;
      }
    });

    // -----------------------------------------------------------------
    // FC-05: Strict CORS origin allowlist
    // -----------------------------------------------------------------
    console.log('\n[FC-05] CORS & CSRF Origin Allowlist');

    await runTest('Production CORS rejects localhost and wildcard vercel/render origins', async () => {
      const prodEnv = { NODE_ENV: 'production', CLIENT_URL: 'https://flashchat.app' };
      assert.deepStrictEqual(getAllowedOrigins(prodEnv), ['https://flashchat.app']);
      assert.strictEqual(isOriginAllowed('https://flashchat.app', prodEnv), true);
      assert.strictEqual(isOriginAllowed('http://localhost:5173', prodEnv), false);
      assert.strictEqual(isOriginAllowed('https://evil.vercel.app', prodEnv), false);
      assert.strictEqual(isOriginAllowed('https://evil.onrender.com', prodEnv), false);
    });

    await runTest('Development CORS allows localhost defaults but still rejects arbitrary vercel/render origins', async () => {
      const devEnv = { NODE_ENV: 'development', CLIENT_URL: 'http://localhost:5173' };
      assert.strictEqual(isOriginAllowed('http://localhost:5173', devEnv), true);
      assert.strictEqual(isOriginAllowed('https://evil.vercel.app', devEnv), false);
      assert.strictEqual(isOriginAllowed('https://evil.onrender.com', devEnv), false);
    });

    // -----------------------------------------------------------------
    // FC-10: Production docker-compose has no hardcoded password defaults
    // -----------------------------------------------------------------
    console.log('\n[FC-10] Production Compose Secret Defaults');

    await runTest('docker-compose.prod.yml contains no hardcoded DB or Redis password defaults', async () => {
      const composePath = path.resolve(__dirname, '../../docker-compose.prod.yml');
      const content = fs.readFileSync(composePath, 'utf8');
      assert.strictEqual(content.includes('redispassword123'), false);
      assert.strictEqual(content.includes('flashsecurepass123'), false);
      assert.strictEqual(content.includes(':-flashadmin'), false);
    });

    // -----------------------------------------------------------------
    // Phase 2 Hardening Checks (Unique JTI, Reply Isolation, Block, TURN)
    // -----------------------------------------------------------------
    console.log('\n[Phase 2] Token Uniqueness, Reply Isolation, Block Enforcement & TURN');

    await runTest('Same-second refresh and access tokens always have unique jti values', async () => {
      const rt1 = authService.generateRefreshToken(userA);
      const rt2 = authService.generateRefreshToken(userA);
      assert.notStrictEqual(rt1, rt2);
      const d1 = jwt.decode(rt1);
      const d2 = jwt.decode(rt2);
      assert.ok(d1.jti && d2.jti);
      assert.notStrictEqual(d1.jti, d2.jti);
      assert.strictEqual(d1.iss, 'flash-chat');
      assert.strictEqual(d1.aud, 'flash-chat-api');
      assert.throws(() => authService.verifyAccessToken(rt1));
      assert.throws(() => authService.verifyRefreshToken(authService.generateAccessToken(userA)));
    });

    await runTest('sendMessage rejects cross-conversation replyTo references', async () => {
      const otherConvId = new mongoose.Types.ObjectId().toString();
      const foreignReplyId = new mongoose.Types.ObjectId().toString();
      const origFindOne = Conversation.findOne;
      const origBlockExists = Block.exists;
      const origMsgFindByIdInner = Message.findById;

      Conversation.findOne = async () => ({
        _id: convId,
        type: 'group',
        members: [{ user: userA, role: 'member' }]
      });
      Block.exists = async () => null;
      Message.findById = (id) => ({
        select: async () => (String(id) === foreignReplyId ? { _id: foreignReplyId, conversation: otherConvId } : null)
      });

      try {
        await assert.rejects(
          () => chatService.sendMessage(userA, { conversationId: convId, text: 'hi', replyTo: foreignReplyId }),
          /does not belong to this conversation/i
        );
      } finally {
        Conversation.findOne = origFindOne;
        Block.exists = origBlockExists;
        Message.findById = origMsgFindByIdInner;
      }
    });

    await runTest('sendMessage rejects messages in blocked direct conversations', async () => {
      const origFindOne = Conversation.findOne;
      const origBlockExists = Block.exists;

      Conversation.findOne = async () => ({
        _id: convId,
        type: 'direct',
        members: [{ user: userA }, { user: userB }]
      });
      Block.exists = async () => ({ _id: 'block-1' });

      try {
        await assert.rejects(
          () => chatService.sendMessage(userA, { conversationId: convId, text: 'blocked msg' }),
          /blocked user/i
        );
      } finally {
        Conversation.findOne = origFindOne;
        Block.exists = origBlockExists;
      }
    });

    await runTest('revokeUserFromConversationRoom evicts sockets and emits conversation:removed', async () => {
      const leftRooms = [];
      const events = [];
      const mockIo = {
        use: () => {},
        on: () => {},
        in: (room) => ({
          socketsLeave: (target) => leftRooms.push({ room, target })
        }),
        to: (room) => ({
          emit: (ev, payload) => events.push({ room, ev, payload })
        })
      };
      initSocketIO(mockIo);
      revokeUserFromConversationRoom(userB, convId);
      assert.strictEqual(leftRooms.length, 1);
      assert.strictEqual(leftRooms[0].room, `user:${userB}`);
      assert.strictEqual(leftRooms[0].target, `conv:${convId}`);
      assert.strictEqual(events.length, 1);
      assert.strictEqual(events[0].ev, 'conversation:removed');
      assert.strictEqual(events[0].payload.conversationId, convId);
    });

    await runTest('infra/turnserver.conf contains no hardcoded TURN password or static secret', async () => {
      const turnPath = path.resolve(__dirname, '../../infra/turnserver.conf');
      const content = fs.readFileSync(turnPath, 'utf8');
      assert.strictEqual(content.includes('flashchatpassword123'), false);
      assert.strictEqual(content.includes('flashchat_coturn_static_auth_secret_2026'), false);
    });
  } finally {
    Conversation.findOne = origConvFindOne;
    Conversation.find = origConvFind;
    Message.findById = origMsgFindById;
    Message.findOne = origMsgFindOne;
    Message.create = origMsgCreate;
    User.findById = origUserFindById;
    User.findByIdAndUpdate = origUserFindByIdAndUpdate;
    User.find = origUserFind;
  }

  console.log('\n===================================================================');
  console.log(`Phase 1 Security Regression Results: ${passed} Passed, ${failed} Failed`);
  console.log('===================================================================\n');

  process.exit(failed > 0 ? 1 : 0);
}

main();
