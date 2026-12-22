# FlashChat Security Report

Date: 2026-12-22

## Remediated Findings
- **JWT Hardening (Critical):** Separate `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET` enforced; legacy `JWT_SECRET` fallback removed; strict `iss: 'flash-chat'`, `aud: 'flash-chat-api'`, `type`, and unique `jti` (`crypto.randomUUID()`) enforced on every token. Production startup validates `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, and `PHONE_HASH_SECRET` (>= 32 chars, no default placeholders).
- **Session Revocation & Token Storage (High):** Refresh tokens hashed with SHA-256 in `user.refreshTokens`; active access tokens blacklisted in Redis on `logout` (15m TTL); both HTTP and Socket.IO auth middleware reject blacklisted tokens immediately.
- **Media Ownership & Deletion (Critical):** `MediaAsset` tracks owner, visibility, and resource type. `DELETE /api/upload/:publicId` enforces owner or `admin` role.
- **Conversation & Message Isolation (Critical):** `replyTo` must belong to the same `conversationId`; `forwardedFrom` requires membership in the source conversation; existing direct chats enforce bidirectional `Block.exists` checks.
- **Group Socket Room Revocation (Critical):** `revokeUserFromConversationRoom` evicts active sockets from `conv:<id>` and emits `conversation:removed` on `removeMember` and `leaveGroup`.
- **WebRTC Signaling Authorization (Critical):** `verifyCallParticipant` validates caller/target participation on `call:offer`, `call:answer`, `call:ice`, `call:toggle`, `call:switch-to-video`, and caller-only `call:cancel`.
- **SSRF Protection (Critical):** `linkPreviewService` uses `redirect: 'manual'` (max 5 hops) validating every redirect target with `validateSafeUrl`, plus a streaming 1 MB response cap.
- **Hardcoded TURN Credentials (High):** Removed hardcoded password and static secret from `infra/turnserver.conf`.
- **Production OTP Integrity (High):** `otpService` fails fast in production if SMS (Twilio) or email (Nodemailer) delivery fails instead of returning mock success.

## Remaining Security Items
- Separate private chat attachments behind authenticated download endpoints or short-lived signed URLs rather than serving local fallback `/uploads` publicly.
- Run `npm audit --omit=dev` in an online environment/CI to patch `react-router`, `react-router-dom`, `archiver`, `minimatch`, `readdir-glob`, and plan migration off deprecated `multer` 1.x.
- Rotate any credentials previously present in Git history (e.g. old TURN test secret) and ensure production uses generated secrets.
