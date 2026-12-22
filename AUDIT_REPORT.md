# FlashChat Audit Report

Date: 2026-12-22

## Executive Summary
A focused defensive audit and remediation pass was executed across FlashChat's MERN backend, Socket.IO layer, React store, database models, and deployment configs without introducing new overlapping providers or breaking existing functionality.

## Issues Discovered & Remediated

| # | Severity | File | Issue & Root Cause | Fix Implemented |
|---|---|---|---|---|
| 1 | Critical | `server/models/Message.js` | Mongoose 9 removed `next` callback from `pre('save')` hooks, throwing `TypeError: next is not a function` on message save in CI (MongoDB 7.0). | Removed `next` param/call from `messageSchema.pre('save')`. |
| 2 | Critical | `server/config/env.js`, `server/middleware/authMiddleware.js`, `server/services/auth/authService.js`, `server/sockets/socketHandler.js` | Legacy `JWT_SECRET` fallback with default placeholder allowed weak verification and skipped strict `iss`/`aud`/`type` checks. | Removed `JWT_SECRET` default and verification fallbacks; enforced `issuer`, `audience`, `type`, and production secret strength validation (`JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `PHONE_HASH_SECRET`). |
| 3 | Critical | `server/services/auth/authService.js` | Same-second issued access/refresh tokens lacked unique `jti`, producing identical tokens within 1 second. | Added `jwtid: crypto.randomUUID()` and optional `sid` support to both token generators. |
| 4 | Critical | `server/routes/uploadRoutes.js`, `server/models/MediaAsset.js` | `DELETE /api/upload/:publicId` did not track or verify media ownership. | Added `MediaAsset` model; recorded ownership on uploads; enforced owner or `admin` role on delete (`404`/`403`). |
| 5 | Critical | `server/services/chatService.js` | `replyTo` and `forwardedFrom` references were not checked for conversation membership. | Verified `replyTo` belongs to the exact same `conversationId`; validated `forwardedFrom` via `getAuthorizedMessage`. |
| 6 | Critical | `server/controllers/chatController.js`, `server/sockets/socketHandler.js`, `client/src/store/useChatStore.js` | Removed/leaving group members retained active Socket.IO room access (`conv:<id>`). | Added `revokeUserFromConversationRoom` (`socketsLeave` + `conversation:removed`); wired into `removeMember`, `leaveGroup`, and client store (also cleaned up duplicate `pending:delivered` and `conversation:request` listeners). |
| 7 | Critical | `server/sockets/callSocket.js` | WebRTC signaling events (`call:offer`, `call:answer`, `call:ice`, `call:toggle`, `call:switch-to-video`, `call:cancel`) did not verify caller/target participation. | Added `verifyCallParticipant` check and enforced caller-only `call:cancel`. |
| 8 | Critical | `server/services/linkPreviewService.js` | Followed redirects blindly (`redirect: 'follow'`) before validating target URL and buffered full body via `arrayBuffer()` before slicing to 1 MB. | Switched to `redirect: 'manual'` (max 5 hops, validating every `Location` with `validateSafeUrl`) and streaming 1 MB cap via `getReader()`. |
| 9 | High | `server/controllers/authController.js`, `server/middleware/authMiddleware.js`, `server/sockets/socketHandler.js` | Refresh tokens were stored in plaintext in `user.refreshTokens`; logout did not revoke active access token. | Hashed refresh tokens with SHA-256 before storage/lookup/pull; blacklisted access token on logout; checked `redisService.isTokenBlacklisted(token)` on HTTP & Socket.IO auth. |
| 10 | High | `server/services/chatService.js`, `server/models/Message.js` | Direct-chat `sendMessage` lacked block checks, non-atomic `$set` unread updates, and DB-level `clientId` dedup. | Added `Block.exists` check, unique partial compound index `{ conversation: 1, clientId: 1 }` with `E11000` recovery, and atomic `$inc` unread counters. |
| 11 | High | `server/models/ScheduledMessage.js`, `server/services/schedulerService.js` | `dispatchDueMessages` fetched pending jobs non-atomically, allowing multi-instance duplicate sends. | Implemented atomic `findOneAndUpdate` claiming (`status: 'processing'`), stale job reclaim after 2m, retry cap (3), and idempotent `clientId: scheduled_<id>`. |
| 12 | High | `server/services/otpService.js` | Production OTP delivery failure returned `success: true, mock: true`. | Cleared Redis OTP/cooldown keys and threw an error in production when `!delivered`. |
| 13 | High | `infra/turnserver.conf` | Hardcoded local password and static auth secret committed in config. | Replaced with `use-auth-secret` and deployment-time env placeholder. |
| 14 | Medium | `server/routes/aiRoutes.js` | Zod 4 removed `result.error.errors`, causing runtime `TypeError` on validation errors. | Updated to `result.error.issues.map(...)`. |

## Remaining Limitations & Follow-Ups
- **Private media delivery:** `/uploads` still serves local fallback files statically so local `<img>` avatars continue working; separate public avatars from authenticated private chat attachment downloads or signed URLs.
- **Offline message queue:** Client message outbox and ACK exponential backoff can be upgraded to IndexedDB persistence in a follow-up.
- **Testing & tooling:** `server/package.json` `lint` script is a placeholder; real ESLint/Prettier and live MongoDB/Redis integration tests in CI are recommended.
- **Unverified external integrations:** Live MongoDB E2E, Google OAuth, Twilio SMS delivery, Gemini API responses, and real WebRTC calls were not executed in this offline environment.
