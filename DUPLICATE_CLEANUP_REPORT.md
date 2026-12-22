# FlashChat Duplicate Cleanup Report

Date: 2026-12-22

## Code & Listener Duplicates Cleaned
- **JWT Verification Logic:** Consolidated duplicate `jwt.verify` + legacy `JWT_SECRET` fallback logic from `server/middleware/authMiddleware.js` and `server/sockets/socketHandler.js` into canonical `authService.verifyAccessToken(token)` in `server/services/auth/authService.js`.
- **Socket.IO Duplicate Listeners:** Added missing `socket.off('pending:delivered')`, `socket.off('conversation:request')`, and `socket.off('conversation:removed')` cleanup in `client/src/store/useChatStore.js` before re-registering listeners on reconnect.
- **Provider Overlap Check:** Confirmed **Twilio** is used exclusively in `server/services/otpService.js` for SMS OTP (no duplicate messaging/email usage).

## Files Deleted
- None deleted blindly. Existing files were retained where runtime/test references were present.

## Database Duplicate Cleanup Script
Added `server/scripts/cleanupDuplicates.js`:
- **Default mode:** `--dry-run` (strictly read-only).
- **Mutating mode:** Requires both `--apply` and `--confirm-backup`.
- Reports duplicate normalized user emails/phones (manual review only; never auto-merged), duplicate direct `memberKey` conversations (reassigns messages to canonical conversation), duplicate `(conversation, clientId)` messages, duplicate `(blocker, blocked)` records, and duplicate `(owner, phone)` contacts.
