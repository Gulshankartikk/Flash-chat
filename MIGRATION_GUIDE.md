# FlashChat Migration Guide

Date: 2026-12-22

## 1. Pre-Migration Backup
Always take a backup before running any mutating script or adding unique indexes:
```bash
mongodump --uri="$MONGO_URI" --out=./backup-$(date +%Y%m%d)
```

## 2. Duplicate Detection & Cleanup (`server/scripts/cleanupDuplicates.js`)
Run in safe read-only dry-run mode first:
```bash
node server/scripts/cleanupDuplicates.js
```
Review reported duplicate counts. To apply cleanup after verifying your backup:
```bash
node server/scripts/cleanupDuplicates.js --apply --confirm-backup
```
Note: Duplicate user accounts (email/phone) are **never** auto-merged and require manual review.

## 3. New Indexes
- `messages`: Unique partial compound index `{ conversation: 1, clientId: 1 }` (`partialFilterExpression: { clientId: { $type: 'string', $gt: '' } }`). Run `cleanupDuplicates.js` before deploying if legacy duplicate `clientId` records exist.
- `mediaassets`: Unique index on `publicId`, index on `owner`.
- `scheduledmessages`: Existing `{ status: 1, scheduledFor: 1 }` index now supports atomic `status: 'processing'` claiming and `attempts`/`claimedAt`/`lastError` fields.

## 4. Session Token Migration (Legacy Plaintext → SHA-256)
`authController.js` now hashes refresh tokens with SHA-256 before storing/looking up in `user.refreshTokens`. Existing logged-in users with legacy plaintext entries will be asked to re-authenticate cleanly upon their next token refresh (which triggers safe session reset).

## 5. Legacy MediaAsset Backfill
Older media files uploaded before `MediaAsset` was introduced do not have ownership rows. Plan a one-time backfill script mapping known `Message.media[].publicId` / `User.avatar` URLs to their owner `_id` before enforcing strict deletion on legacy uploads.

## 6. Rollback
Restore from the `mongodump` backup using `mongorestore --uri="$MONGO_URI" --drop ./backup-<date>` if needed, and redeploy the previous release commit.
