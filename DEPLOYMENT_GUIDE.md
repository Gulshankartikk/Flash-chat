# FlashChat Deployment Guide

Date: 2026-12-22

## Required Production Environment Variables
Ensure all secrets are strong random values (minimum 32 chars) and never committed to Git:
- `NODE_ENV=production`
- `MONGO_URI` (MongoDB 7.0+)
- `REDIS_URL` (Redis recommended for Socket.IO clustering, token blacklist, OTPs, and link preview cache)
- `JWT_ACCESS_SECRET` (min 32 random chars)
- `JWT_REFRESH_SECRET` (min 32 random chars, distinct from access secret)
- `PHONE_HASH_SECRET` (min 32 random chars)
- `CLIENT_URL` (exact production origin for strict CORS)
- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` (Nodemailer email delivery)
- `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_VERIFY_SERVICE_SID` or `TWILIO_PHONE_NUMBER` (SMS OTP only)
- `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`
- `GEMINI_API_KEY` (optional, for Flash AI)
- `TURN_URL`, `TURN_SECRET` (inject `static-auth-secret` at deploy time into Coturn; do not hardcode in `infra/turnserver.conf`)

## Node.js Version
- `mongoose@9.13.6` requires **Node.js >= 20.19.0** (Node 20 LTS latest or Node 22/24).

## Pre-Deploy Checklist
1. Take a MongoDB backup (`mongodump`).
2. Run `node server/scripts/cleanupDuplicates.js` (dry-run) to confirm no duplicate `clientId` or direct conversations block unique indexes.
3. Verify `npm --prefix client run build` succeeds.
4. Confirm CI (`Flash Chat Full CI/CD Pipeline`) passes with live MongoDB 7.0 & Redis services.
5. Configure TLS termination at your reverse proxy/load balancer with WebSocket upgrade support (`Upgrade`, `Connection`).
6. Verify `/api/health` and `/api/ready` respond `200`.

## Rollback
Redeploy the previous Docker image/commit and restore MongoDB from the pre-deploy `mongodump` backup only if schema/data rollback is required.
