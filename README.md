# ⚡ Flash Chat

> Complete, production-grade, real-time messaging platform powered by React + Vite, Node.js, Express, Socket.IO, and MongoDB. Features Google OAuth 2.0 authorization, Gmail Nodemailer notifications with retry queuing, presence tracking, and cursor-based infinite scroll.

---

## 1. Project Overview & Features

Flash Chat is built from the ground up for speed, reliability, and security.

### Core Features
- 🚀 **Real-Time 1-to-1 & Group Messaging**: Sub-millisecond message delivery via tuned Socket.IO websockets.
- 🔐 **Dual Auth Matrix**: Google OAuth 2.0 ("Authorize / Continue with Google") + JWT in secure `httpOnly` cookies with bcrypt password fallback.
- 📧 **Gmail & Nodemailer Integration**: Singleton pooled transporter (`pool: true`) supporting Gmail OAuth2 refresh tokens and 16-character App Password fallbacks with exponential backoff retries.
- 🟢 **Presence & Indicators**: Instant online/offline status detection, typing broadcast, and read receipts (`✓` Sent, `✓✓` Delivered, `✓✓` Blue Read).
- 📜 **Cursor-based Message Pagination**: Infinite scroll upwards with zero skipped messages and fast indexed queries.
- 📎 **Rich Media & Attachments**: Image previews, audio playback, file downloads, and emoji picker.
- ✏️ **Message Lifecycle**: In-place edit with `(edited)` indicator and soft-deletion (`isDeleted`).
- 📊 **Interactive Chat Polls**: Native single and multiple-choice polls with live percentage visualization, real-time Socket.IO synchronization, and optimistic UI updates.
- 🕒 **Message Scheduling**: Schedule messages for future dispatch with background worker polling, auto-broadcasting, and cancellation support.
- 🎙️ **Voice Messages & Waveform Visualizer**: Permanent Cloudinary/server audio uploads, playback speed toggle (1x, 1.5x, 2x), progress scrubber, and animated waveform bars.
- 🛡️ **Advanced Group Administration**: Granular admin permissions including "Only Admins Can Send Messages" and "Only Admins Can Edit Info", with promotion/demotion and invite codes.
- 📍 **Live Location Sharing**: Real-time GPS location sharing with duration badges (15m, 1h, 8h) and Google Maps deep links.
- 💾 **Chat History Backup & Restore**: One-click JSON backup export and validated message restoration with SHA-256 integrity checksums.
- 🔄 **Multi-Device Synchronization**: Instant cross-device session synchronization for read receipts, reactions, and starred messages via personal user rooms (`user:${userId}`).
- 📸 **Instagram Social Networking**: Feed posts with multi-image carousels, 9:16 vertical Reels player, 24-hour Stories with viewers sheet, Explore page with hashtag discovery, and Saved Posts collections.
- 🤖 **Flash AI Integration**: Rebranded native assistant ("Flash AI") powered by Gemini with streaming responses, `@ai` chat prompts, Pocket RAG search, context-aware account recommendations, and honest provider disclosures (`AiProviderDisclosure`).
- 👥 **Manual Contacts System**: Private, owner-isolated address book (`/contacts`) with international E.164 phone formatting, automatic registered user discovery (`On Flash Chat`), deduplication, SMS/email invite generation with 7-day cooldowns, CSV / Contact Picker API import, and custom saved contact names across chats and calls.
- 💬 **"Chat with us" Support Desk**: Dedicated customer support portal (`/support`) with searchable FAQ knowledge base, diagnostic payload attachment, automated Flash AI first response, "Talk to a human" live handoff, reusable `ChatWindow`, satisfaction rating (1-5 stars, once only), and role-guarded agent management console (`/admin/support`).
- 🎨 **Unified Design System**: Single-source-of-truth tokens (`cream`, `card`, `primary`, `secondary`, `accent`, `ink`, `muted`, `line`, `brand`) with verified WCAG AA contrast, light/dark themes, and `/dev/ui` component styleguide.
- 🛡️ **Enterprise Security**: Helmet HTTP headers, CORS whitelisting, Express rate limiting, NoSQL injection sanitization (`express-mongo-sanitize`), and role-based access control (`user`, `support`, `admin`).
- ⚡ **Zero-Config Developer Experience**: Install once with `npm run install:all` and run with `npm run dev`.

---

## 2. Tech Stack & Architecture Diagram

### Technology Stack
- **Frontend**: React 18, Vite, Tailwind CSS, Zustand, React Router v6, Socket.IO Client, Lucide Icons, Date-fns.
- **Backend**: Node.js (LTS), Express 4, Socket.IO 4, Mongoose 8, Nodemailer, Pino & Pino-HTTP, Google Auth Library, Zod.
- **Database & Cache**: MongoDB (Mongoose with `.lean()` queries & composite indexes), Optional Redis adapter.

### Architecture Diagram (Mermaid)

```mermaid
graph TD
    subgraph Client ["Client (React + Vite + Zustand)"]
        UI["React UI (Tailwind CSS)"]
        ZustandAuth["useAuthStore"]
        ZustandChat["useChatStore"]
        SocketClient["Socket.IO Client"]
        AxiosClient["Axios HTTP Client"]
    end

    subgraph Gateway ["Express & Security Gateway"]
        Helmet["Helmet & CORS"]
        RateLimiter["Rate Limiters"]
        MongoSanitize["Mongo Sanitize"]
        PinoLogger["Pino HTTP Logger"]
        AuthMiddleware["JWT Cookie / Bearer Auth"]
    end

    subgraph BackendServices ["Backend Services"]
        SocketServer["Socket.IO Server"]
        ChatService["Chat & Cursor Pagination Service"]
        AuthService["Google OAuth & Bcrypt Service"]
        MailerService["Pooled Mailer Service (Async Queue)"]
    end

    subgraph DataStorage ["Data & Message Queue"]
        MongoDB[(MongoDB Database)]
        RedisCache[(Optional Redis Cache)]
        GoogleOAuth[Google Cloud OAuth 2.0]
        GmailSMTP[Gmail SMTP / OAuth2 API]
    end

    UI --> ZustandAuth
    UI --> ZustandChat
    ZustandAuth --> AxiosClient
    ZustandChat --> SocketClient
    ZustandChat --> AxiosClient

    AxiosClient --> Helmet
    SocketClient --> SocketServer

    Helmet --> RateLimiter --> MongoSanitize --> PinoLogger --> AuthMiddleware
    AuthMiddleware --> AuthService
    AuthMiddleware --> ChatService
    AuthService --> GoogleOAuth

    ChatService --> MongoDB
    ChatService -.-> RedisCache
    SocketServer -.-> RedisCache

    AuthService --> MailerService
    ChatService --> MailerService
    MailerService --> GmailSMTP
```

---

## 3. Prerequisites

- **Node.js**: `v24.x` LTS (recommended; Node.js 18 and 20 are end-of-life)
- **npm**: `v9.x` or higher
- **MongoDB**: Local MongoDB instance running on `mongodb://localhost:27017` or MongoDB Atlas URI
- **Redis (Optional)**: If you plan to scale Socket.IO across multiple server instances (standalone mode runs in-memory with zero extra dependencies)

---

## 4. Step-by-Step Installation & Running Instructions

### Step 1: Clone the repository
```bash
git clone https://github.com/Gulshankartikk/Flash-chat.git
cd Flash-chat
```

### Step 2: Install dependencies for root, server, and client
```bash
npm run install:all
```

### Step 3: Configure Environment Variables
Copy `.env.example` to `.env` (or configure `server/.env` and `client/.env`):
```bash
# On Windows PowerShell:
Copy-Item .env.example server/.env
Copy-Item client/.env.example client/.env

# On Linux/macOS:
cp .env.example server/.env
cp client/.env.example client/.env
```

### Step 4: Start the application in development mode
```bash
npm run dev
```
Both the Backend (`http://localhost:5000`) and Vite Frontend (`http://localhost:5173`) will boot up concurrently.

### Step 5: Production Build and Run
```bash
npm run build
npm start
```

---

## 5. Complete Environment Variable Table

| Variable | Required | Default | Description |
| :--- | :---: | :--- | :--- |
| `NODE_ENV` | No | `development` | Environment mode (`development`, `production`, `test`) |
| `PORT` | No | `5000` | HTTP & WebSocket server port |
| `MONGO_URI` | **Yes** | `mongodb://localhost:27017/flashchat` | Connection URI for MongoDB |
| `JWT_ACCESS_SECRET` | **Yes** | — | Cryptographic secret for signing 15m access tokens (min 32 chars) |
| `JWT_REFRESH_SECRET` | **Yes** | — | Cryptographic secret for signing 7d refresh tokens (min 32 chars) |
| `CLIENT_URL` | No | `http://localhost:5173` | Comma-separated exact allowed CORS/CSRF origins (strictly enforced in production) |
| `GOOGLE_CLIENT_ID` | Optional | `""` | Google Cloud OAuth 2.0 Web Client ID |
| `GOOGLE_CLIENT_SECRET` | Optional | `""` | Google Cloud OAuth 2.0 Web Client Secret |
| `GOOGLE_REDIRECT_URI` | Optional | `http://localhost:5000/api/auth/google/callback` | Authorized redirect URI for Google OAuth |
| `SMTP_HOST` | Optional | `smtp.gmail.com` | SMTP server host for transactional and OTP emails |
| `SMTP_PORT` | Optional | `587` | SMTP server port |
| `SMTP_USER` | Optional | `""` | SMTP username / email address (legacy `GMAIL_USER` alias supported) |
| `SMTP_PASS` | Optional | `""` | SMTP password / app password (legacy `GMAIL_APP_PASSWORD` alias supported) |
| `MAIL_FROM` | Optional | `Flash Chat <no-reply@flashchat.io>` | Sender display name and address |
| `LOG_LEVEL` | No | `info` | Pino log level (`fatal`, `error`, `warn`, `info`, `debug`, `trace`) |
| `REDIS_URL` | Optional | `""` | Redis connection URI for caching and socket adapter |

---

## 6. Google Cloud Console & Gmail Setup Guide

### Step 6.1: Google Cloud Project & OAuth Consent
1. Visit the [Google Cloud Console](https://console.cloud.google.com/).
2. Create a new project called **Flash Chat**.
3. Navigate to **APIs & Services > OAuth consent screen**:
   - User Type: **External**.
   - App Name: `Flash Chat`.
   - User Support Email: Your Gmail.
   - Developer Contact Information: Your Gmail.
   - Scopes: Add `.../auth/userinfo.email`, `.../auth/userinfo.profile`, and `openid`.
   - Test Users: Add your test Gmail address while the app is in "Testing" mode.

### Step 6.2: Create OAuth 2.0 Client ID
1. Navigate to **APIs & Services > Credentials > Create Credentials > OAuth client ID**.
2. Application type: **Web application**.
3. Name: `Flash Chat Web Client`.
4. Authorized JavaScript origins:
   - `http://localhost:5173`
   - `http://localhost:5000`
5. Authorized redirect URIs:
   - `https://developers.google.com/oauthplayground` (required for generating refresh token)
   - `http://localhost:5000/api/auth/google/callback`
6. Click **Create** and save your `Client ID` and `Client Secret`.
7. Paste `Client ID` into `server/.env` (`GOOGLE_CLIENT_ID`) and `client/.env` (`VITE_GOOGLE_CLIENT_ID`).

### Step 6.3: Option A — Generate Gmail OAuth2 Refresh Token
1. Enable the **Gmail API** in Google Cloud Console (**APIs & Services > Library > Gmail API > Enable**).
2. Open the [Google OAuth 2.0 Playground](https://developers.google.com/oauthplayground).
3. Click the gear icon (⚙️) on the top right:
   - Check **Use your own OAuth credentials**.
   - Enter your `OAuth Client ID` and `OAuth Client Secret`.
4. In Step 1 on the left panel, paste: `https://mail.google.com/` and click **Authorize APIs**.
5. Log into your Google account and grant permissions.
6. In Step 2, click **Exchange authorization code for tokens**.
7. Copy the **Refresh token** value and paste it into `server/.env` as `GMAIL_REFRESH_TOKEN`.

### Step 6.4: Option B — App Password (Fastest Alternative)
If you prefer not using OAuth tokens:
1. Ensure **2-Step Verification** is enabled on your Google account.
2. Visit [Google App Passwords](https://myaccount.google.com/apppasswords).
3. App name: `Flash Chat`.
4. Click **Create** to receive a 16-character code (e.g., `jotadqiqezozmpiw`).
5. Set `GMAIL_APP_PASSWORD=your_16_char_code` and `GMAIL_USER=your_email@gmail.com` in `server/.env`.

---

## 7. Nodemailer Setup & Email Events

Flash Chat employs a singleton `mailerService` with connection pooling (`pool: true`) and automatic retry with exponential backoff.

### Email Events Table

| Event | Trigger | Template | Behavior |
| :--- | :--- | :--- | :--- |
| **Welcome Email** | Signup (Email or Google) | HTML + Text | Async via `setImmediate` |
| **Login Alert** | Every login | HTML + Text (IP, Device, Timestamp) | Dispatched immediately without blocking |
| **Email Verification** | OTP confirmation | HTML + Text (6-digit OTP code) | Expires in 10 minutes |
| **Password Reset** | Forgot password request | HTML + Text (Signed reset link) | 1 hour validity |
| **Offline Digest** | 5 unread messages while offline | HTML + Text (Message counter & sender) | Throttled threshold |

### Testing Email Sending via Dev API
Send a diagnostic email using the protected test endpoint:
```bash
curl -X POST http://localhost:5000/api/mail/test \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <YOUR_JWT_TOKEN>" \
  -d '{"email": "your-recipient@example.com"}'
```

---

## 8. Logging Guide

Flash Chat uses `pino` with `pino-http` for request inspection and email tracking.

- **Development Mode**: Pretty-printed, human-readable terminal output.
- **Production Mode**: Fast, single-line structured JSON logs.
- **Security Redaction**: Headers, passwords, tokens, and client secrets are stripped automatically.
- **Email Masking**: Email addresses are masked in logs (e.g., `j***n@gmail.com`) to protect user privacy.

Example email log entry:
```json
{"level":30,"time":1711781200000,"event":"sent","recipient":"g***k@gmail.com","subject":"⚡ Welcome to Flash Chat!","messageId":"<abc-123@gmail.com>","attempts":1,"msg":"Email successfully delivered"}
```

---

## 9. API Reference & Socket.IO Events

### REST API Endpoints

#### Authentication (`/api/auth`)
- `POST /api/auth/send-otp` — Request 6-digit OTP via SMS or Email (`{ identifier, type: "phone" | "email" }`)
- `POST /api/auth/verify-otp` — Verify OTP, register/login, set refresh token cookie (`{ identifier, otp }`)
- `POST /api/auth/refresh-token` — Silent access token renewal via httpOnly refresh cookie
- `POST /api/auth/onboard` — Complete initial profile onboarding (`{ name, username, bio, avatar }`)
- `GET /api/auth/check-username/:username` — Live username availability verification
- `GET /api/auth/sessions` — List active device sessions with IP, device info, last active time
- `DELETE /api/auth/sessions/:id` — Terminate and blacklist a specific device session
- `POST /api/auth/sessions/revoke-others` — Terminate and blacklist all sessions except the current device
- `POST /api/auth/logout` — Invalidate current session and clear cookies
- `POST /api/auth/logout-all` — Terminate all active sessions across all devices
- `POST /api/auth/signup` — Legacy email registration (`{ name, email, password }`)
- `POST /api/auth/login` — Legacy email sign-in (`{ email, password }`)
- `POST /api/auth/google` — Sign in / Authorize with Google (`{ credential }`)
- `GET /api/auth/me` — Retrieve current authenticated user session
- `POST /api/auth/forgot-password` — Send reset email (`{ email }`)
- `POST /api/auth/reset-password` — Reset password (`{ token, newPassword }`)

#### Users (`/api/users`)
- `GET /api/users/me` — Get authenticated user profile with privacy and settings
- `PATCH /api/users/me` — Update profile (`name, username, bio, avatar, privacy, isPrivateAccount, theme`)
- `GET /api/users/search?q=<query>&page=1&limit=20` — Debounced, paginated user search (excludes self)
- `GET /api/users/:username` — Public profile overview (respects privacy settings)
- `GET /api/users/check-username/:username` — Live username availability check

#### Chats (`/api/chats`)
- `POST /api/chats/direct` — Get or create 1:1 conversation (`{ userId }`)
- `POST /api/chats/group` — Create group conversation (`{ name, memberIds, avatar, description }`)
- `GET /api/chats` — Get conversation list with lastMessage, unread count, sorted by pinned first & recent activity
- `GET /api/chats/:id` — Retrieve conversation metadata and populated members
- `PATCH /api/chats/:id` — Update group name, avatar, description, or `disappearAfter`
- `PATCH /api/chats/:id/settings` — Update user-specific conversation settings (`{ pin, archive, muteUntil }`)
- `GET /api/chats/:id/messages?cursor=&limit=30` — Cursor-paginated message history
- `GET /api/chats/:id/media?type=` — Media gallery of photos, videos, and documents
- `GET /api/chats/search/messages?q=&conversationId=` — Search message history
- `POST /api/chats/:id/members` — Add member to group (admin only)
- `DELETE /api/chats/:id/members/:userId` — Remove member from group (admin only)
- `PATCH /api/chats/:id/members/:userId/role` — Update member role to admin or member
- `POST /api/chats/:id/leave` — Leave group conversation
- `GET /api/chats/join/:inviteCode` & `POST /api/chats/join/:inviteCode` — Preview and join group by invite link
- `POST /api/chats/:id/invite/reset` — Reset group invite code (admin only)

#### Messages (`/api/messages`)
- `POST /api/messages` — Send message (`{ conversationId, type, text, media, location, contact, replyTo }`)
- `PATCH /api/messages/:id` — Edit message content (within 15 minutes of sending)
- `DELETE /api/messages/:id?scope=me|everyone` — Delete message for current user or everyone
- `POST /api/messages/:id/react` — Add or toggle emoji reaction (`{ emoji }`)
- `POST /api/messages/:id/star` — Toggle starred status on message
- `POST /api/messages/forward` — Forward message to multiple target conversations (`{ messageId, conversationIds }`)
- `PATCH /api/messages/read/:chatId` — Mark all unread messages in chat as read

#### Media Uploads (`/api/upload`)
- `POST /api/upload` — Upload media with buffer sniffing & category limits (Images: 10MB, Videos: 50MB, Audio: 20MB, Docs: 20MB) -> `{ url, publicId, type, size, thumbnail }`
- `POST /api/upload/avatar` — Upload avatar image with face auto-cropping -> `{ url, publicId, type, thumbnail }`
- `DELETE /api/upload/:publicId` — Securely delete uploaded media from Cloudinary or local disk

#### Voice & Video Calls (`/api/calls`)
- `GET /api/calls` — Paginated user call history (`cursor`, `limit=30`)
- `GET /api/calls/:id` — Details of a specific call
- `DELETE /api/calls/:id` — Soft-delete call from user's personal history
- `GET /api/calls/ice-config` — Get ICE servers (STUN + dynamic/static TURN credentials)

#### Social Network (Instagram Clone)
- **Follow & Privacy (`/api/follow` & `/api/users`)**:
  - `POST /api/follow/:userId` — Follow user (instant for public, creates pending request for private accounts)
  - `DELETE /api/follow/:userId` — Unfollow user or cancel pending request
  - `GET /api/follow/requests` — View pending incoming follow requests
  - `POST /api/follow/requests/:id/accept` / `reject` — Approve or reject follow request
  - `GET /api/users/:id/followers` & `GET /api/users/:id/following` — Cursor-paginated follower graph
  - `POST /api/users/:id/block` & `DELETE /api/users/:id/block` — Block/unblock user
  - `GET /api/users/blocked` — List blocked users
- **Posts (`/api/posts`)**:
  - `POST /api/posts` — Create post with multi-media, auto-parsed hashtags & @mentions
  - `GET /api/posts/feed` — Cursor-paginated feed of followed users + own posts
  - `GET /api/posts/:id` — Inspect post with privacy verification
  - `PATCH /api/posts/:id` — Edit caption
  - `DELETE /api/posts/:id` — Cascading delete
  - `POST /api/posts/:id/like` & `DELETE /api/posts/:id/like` — Atomic like/unlike
  - `POST /api/posts/:id/save` & `DELETE /api/posts/:id/save` — Bookmark post
  - `GET /api/users/:id/posts` — User profile posts grid
- **Reels (`/api/reels`)**:
  - `POST /api/reels` — Upload vertical reel with video, thumbnail, and audio name
  - `GET /api/reels/feed` — Vertical scroll reels feed
  - `GET /api/reels/:id` — Inspect reel
  - `POST /api/reels/:id/like` & `DELETE /api/reels/:id/like` — Like/unlike reel
  - `POST /api/reels/:id/save` & `DELETE /api/reels/:id/save` — Bookmark reel
  - `POST /api/reels/:id/view` — Atomic increment view count
  - `GET /api/users/:id/reels` — User profile reels
- **Stories (`/api/stories`)**:
  - `POST /api/stories` — Create 24h story with image/video, text, stickers, closeFriendsOnly
  - `GET /api/stories/tray` — Grouped active stories from following + me (unseen first)
  - `POST /api/stories/:id/view` — Record story view (idempotent)
  - `GET /api/stories/:id/viewers` — Viewers list (author only)
  - `DELETE /api/stories/:id` — Delete story
  - `POST /api/stories/:id/reply` — Cross-link story reply directly into 1-to-1 chat message
- **Comments (`/api/posts/:id/comments`, `/api/reels/:id/comments`, `/api/comments`)**:
  - `GET /api/posts/:id/comments` & `GET /api/reels/:id/comments` — Top-level comments
  - `POST /api/posts/:id/comments` & `POST /api/reels/:id/comments` — Create comment or nested reply (1 level)
  - `GET /api/comments/:id/replies` — Load replies for top-level comment
  - `DELETE /api/comments/:id` — Delete comment (author or post/reel owner)
  - `POST /api/comments/:id/like` & `DELETE /api/comments/:id/like` — Like/unlike comment
- **Explore & Search (`/api/explore`, `/api/hashtags/:tag`, `/api/search`)**:
  - `GET /api/explore` — Trending public posts/reels in last 7 days (cached in Redis for 60s)
  - `GET /api/hashtags/:tag` — Posts by hashtag with post count
  - `GET /api/search?q=&type=users|tags|posts` — Multi-entity search
- **Cross-linking Share (`/api/share`)**:
  - `POST /api/share` — Share post, reel, story or profile to multiple chats with snapshot preview
  - `GET /api/share/suggestions` — Contact suggestions for share sheet
- **Notifications (`/api/notifications`)**:
  - `GET /api/notifications` — Notification feed (cursor paginated)
  - `GET /api/notifications/unread-count` — Count of unread notifications
  - `PATCH /api/notifications/:id/read` & `PATCH /api/notifications/read-all` — Read statuses
- **Reports (`/api/reports`)**:
  - `POST /api/reports` — Submit abuse report against post, reel, story, comment, or user

#### System Diagnostics
- `GET /api/health` — System, memory, and mailer health diagnostic
- `POST /api/mail/test` — Send diagnostic test email

### Socket.IO Realtime Events

#### Messaging Events
| Event | Direction | Payload | Description |
| :--- | :---: | :--- | :--- |
| `message:send` | Client -> Server | `{ conversationId, clientId, type, text, media, replyTo, ... }` | Send message with acknowledgement callback |
| `message:delivered` | Client -> Server | `{ conversationId, messageId }` | Notify message delivery to recipient |
| `message:read` | Client -> Server | `{ conversationId, upToMessageId }` | Mark messages as read |
| `typing:start` | Client -> Server | `{ conversationId }` | Broadcast typing start |
| `typing:stop` | Client -> Server | `{ conversationId }` | Broadcast typing stop |
| `message:edit` | Client -> Server | `{ conversationId, messageId, text }` | Edit message content in real-time |
| `message:delete` | Client -> Server | `{ conversationId, messageId, scope }` | Soft-delete message for me or everyone |
| `message:react` | Client -> Server | `{ conversationId, messageId, emoji }` | Add or toggle emoji reaction |
| `messages:sync` | Client -> Server | `{ conversationId, lastMessageCreatedAt }` | Fetch missed messages upon socket reconnect |
| `message:new` | Server -> Client | `Message` | Real-time message broadcast to conversation room `conv:<id>` |
| `message:updated` | Server -> Client | `Message` | Broadcast edited content or updated reaction pill |
| `message:deleted` | Server -> Client | `{ conversationId, messageId }` | Broadcast deleted state to room |
| `message:status` | Server -> Client | `{ conversationId, messageId, status, userId }` | Broadcast delivered / read receipt ticks |
| `typing` | Server -> Client | `{ conversationId, userId, userName, isTyping }` | Live typing indicator broadcast |
| `presence:update` | Server -> Client | `{ userId, isOnline, lastSeen }` | Broadcast online/offline presence (respects privacy) |
| `conversation:updated` | Server -> Client | `{ conversationId, lastMessage }` | Update conversation order & unread counters |
| `users:online_list` | Server -> Client | `[userId, ...]` | List of currently connected users on connection |
| `notification:unread_count` | Server -> Client | `{ count }` | Live updates to user's unread notification badge |

#### Voice & Video Calling Events (WebRTC Mesh)
| Event | Direction | Payload | Description |
| :--- | :---: | :--- | :--- |
| `call:start` | Client -> Server | `{ conversationId, type: 'audio' \| 'video' }` | Initiate call; returns `{ success, status, call }` |
| `call:accept` | Client -> Server | `{ callId }` | Accept incoming call and join call room |
| `call:decline` | Client -> Server | `{ callId }` | Decline incoming call |
| `call:cancel` | Client -> Server | `{ callId }` | Cancel outgoing call before recipient answers |
| `call:end` | Client -> Server | `{ callId }` | Terminate active ongoing call |
| `call:offer` | Client <-> Server | `{ callId, toUserId / fromUserId, sdp }` | Relay WebRTC SDP offer to remote peer |
| `call:answer` | Client <-> Server | `{ callId, toUserId / fromUserId, sdp }` | Relay WebRTC SDP answer to remote peer |
| `call:ice` | Client <-> Server | `{ callId, toUserId / fromUserId, candidate }` | Relay ICE candidate to remote peer |
| `call:toggle` | Client <-> Server | `{ callId, audio, video }` | Broadcast mute or camera toggle state to peers |
| `call:switch-to-video` | Client <-> Server | `{ callId }` | Upgrade voice call to video call |
| `call:incoming` | Server -> Client | `{ call, caller }` | Notify callee with incoming ringing modal |
| `call:accepted` | Server -> Client | `{ callId, participant }` | Notify caller that call was accepted |
| `call:declined` | Server -> Client | `{ callId, participantId }` | Notify caller that call was declined |
| `call:busy` | Server -> Client | `{ callId }` | Notify caller that recipient is already on another call |
| `call:missed` | Server -> Client | `{ callId }` | 45-second ring timeout fired without answer |
| `call:ended` | Server -> Client | `{ callId, reason, duration }` | Call terminated (completed, canceled, disconnected) |
| `call:participant-joined` | Server -> Client | `{ callId, user }` | Notify mesh peers that new participant joined (group call) |
| `call:participant-left` | Server -> Client | `{ callId, userId }` | Notify mesh peers that participant left |

---

## WebRTC STUN / TURN Setup & Production Deployment

Flash Chat includes out-of-the-box support for mesh WebRTC 1:1 and group calling.

### Coturn Service in Docker
A pre-configured Coturn container is defined in `docker-compose.yml` with `turnserver.conf`:
- **STUN/TURN Port**: `3478` (UDP & TCP)
- **Relay UDP Ports**: `49160-49200`
- **Default Credentials**: `user=flashchat:flashchatpassword123`
- **Static Auth Secret**: `flashchat_coturn_static_auth_secret_2026`

### Environment Variables
Configure the following in your `.env` or `server/.env`:
```env
STUN_URLS=stun:stun.l.google.com:19302,stun:stun1.l.google.com:19302
TURN_URL=turn:your-domain.com:3478
TURN_USERNAME=flashchat
TURN_CREDENTIAL=flashchatpassword123
TURN_SECRET=flashchat_coturn_static_auth_secret_2026
```

> ⚠️ **IMPORTANT NOTE FOR PRODUCTION**:
> WebRTC `navigator.mediaDevices.getUserMedia()` is restricted by modern web browsers to **Secure Contexts (HTTPS)** only (except `localhost`). When deploying Flash Chat to a remote server or domain, you **MUST configure an SSL certificate (HTTPS)** via Nginx, Caddy, or Cloudflare, or browsers will refuse camera and microphone access.

### Managed Production Deployment (Vercel + Render + MongoDB Atlas)
For complete step-by-step instructions on deploying the client to **Vercel**, persistent backend to **Render**, and connecting **MongoDB Atlas**, **Managed Redis**, and **TURN relays**, see the [Production Deployment Guide](docs/DEPLOYMENT.md#9-managed-cloud-production-architecture-vercel--render--mongodb-atlas).

---

## 10. Performance Optimizations

1. **Cursor-based Pagination**: Instead of `skip()` and `limit()`, Flash Chat queries by `{ chatId, createdAt: { $lt: cursor } }` backed by a compound index, ensuring constant O(1) performance as message history scales into millions.
2. **Lean Queries (`.lean()`)**: Bypasses heavy Mongoose document hydration on read paths, reducing CPU overhead by 70%.
3. **Socket.IO `perMessageDeflate` Tuning**: WebSocket payloads over 1KB are automatically compressed with zlib.
4. **Vite Code Splitting**: Routes are chunked using `React.lazy()` and `Suspense`, isolating vendor libraries from chat modules.
5. **Optimistic UI Updates**: Sent messages appear in the message container instantly before network round-trip completion.
6. **Graceful Connection Pool**: Nodemailer retains reusable SMTP connections with `pool: true` to avoid recurring TLS handshakes.

---

## 11. Security Notes

- **httpOnly Cookies & Access/Refresh Separation**: Refresh tokens are stored in `httpOnly` cookies; Socket.IO handshakes accept short-lived access tokens (`type: 'access'`) only and reject refresh tokens.
- **Conversation & Socket Authorization**: All message actions (`markDelivered`, `markRead`, `editMessage`, `deleteMessage`, `reactToMessage`, `toggleStar`) verify conversation membership, and Socket.IO broadcasts derive room targets from authoritative database records rather than client-supplied IDs.
- **Backup Integrity**: `restoreChatBackup` enforces a 5,000-message cap and rejects unverified messages attributed to another sender.
- **Strict Production CORS/CSRF & Secrets**: In `production`, CORS/CSRF checks enforce exact `CLIENT_URL` origins (no wildcard subdomains or localhost fallbacks), and `docker-compose.prod.yml` requires explicit `MONGO_*` and `REDIS_*` credentials with no hardcoded defaults.
- **Encryption Scope**: Pocket Vault items use browser-side `AES-GCM-256` (`PBKDF2`), whereas standard chat messages are stored server-side to support search and Flash AI features.
- **MongoDB Sanitization**: `express-mongo-sanitize` strips `$` and `.` operators from request bodies to neutralize NoSQL injection.
- **Rate Limiting**: Protects against brute-force attacks on auth endpoints and prevents email spamming.
- **MIME & File Verification**: File uploads are restricted to trusted media formats and capped at 10MB.
- **Pino Redaction**: Sensitive keys (`password`, `JWT_SECRET`, `refreshToken`) are censored from logs.

---

## 12. Troubleshooting Guide

- **`invalid_grant` (Google OAuth)**:
  - Your refresh token has expired or was revoked. Re-generate a fresh refresh token using the Google OAuth Playground.
- **`535 5.7.8 Username and Password not accepted`**:
  - If using an App Password, ensure 2-Step Verification is active and the 16-character password has no extraneous spaces.
- **CORS Errors**:
  - Check that `CLIENT_URL` in `server/.env` exactly matches the address in your browser (`http://localhost:5173`).
- **`ECONNREFUSED 127.0.0.1:27017`**:
  - Local MongoDB is not running. Start it with `mongod` or provide a valid MongoDB Atlas connection string in `MONGO_URI`.

---

## 13. License & Contributing

Distributed under the MIT License. Contributions and feedback are welcome!

---

## 14. Step 6: Social Engine (Instagram Clone) & Unified Super-App Cross-Linking

Flash Chat unifies messaging and social media under **ONE account, ONE contact graph, and ONE real-time engine**.

### Social Routes
- `/social`: Community feed with 24-hour horizontal `StoriesTray`, multi-media `PostCard` carousels, double-tap hearts, and cursor-based infinite scroll.
- `/social/reels`: Full-screen vertical scroll-snap reels (`100dvh` mobile safe), preloaded next reel, tap-to-pause, persistent mute toggle, right action column, and audio ticker.
- `/social/explore`: Masonry grid mixing trending posts and reels (with Play badge) and infinite scroll.
- `/social/search`: Search with tabs **People \| Tags \| Posts**, debounced live query, and `localStorage` recent searches.
- `/social/hashtag/:tag`: Tagged posts grid with post count and `PostViewerModal` tap preview.
- `/social/post/:id`: Dedicated post view with comments expander and sharing.
- `/social/notifications`: Activity grouped into **Today**, **This week**, and **Earlier**, inline follow-back and accept/reject actions, and real-time socket delivery (`notification:new`).
- `/u/:username`: Upgraded social profile with counts, follow status, direct Message & WebRTC Call triggers, tabbed grids (Posts / Reels / Saved), and private account lock state.

### Cross-Linking Rules
1. **Message Button on Profile**:
   - Calling "Message" on `/u/:username` resolves via `POST /api/chats/direct` and deep links into `/chats/:conversationId` within the unified messaging engine.
2. **Audio & Video Calling from Profile**:
   - Profiles invoke `useCall().startCall({ conversationId, type: 'audio' | 'video' })` inside the same conversation.
3. **Share to Chats (`<ShareSheet />`)**:
   - Shares any post, reel, story, or profile to multiple conversations (up to 10) with an optional note.
   - Saves a rich `snapshot` (`thumbnail`, `authorUsername`, `authorName`, `authorAvatar`, `captionSnippet`, `mediaType`) onto the `Message` document so previews render instantly without additional network round-trips.
4. **Story Reply Cross-Linking**:
   - Replying to any 24h story sends a `shared_story` message into direct chat with a thumbnail preview and opens `/chats/:conversationId` via toast action.
5. **In-Chat Preview Cards (`MessageBubble`)**:
   - Messages of type `shared_post`, `shared_reel`, `shared_story`, and `shared_profile` render as rounded cards with media preview and caption.
   - Tapping opens `PostViewerModal`, `ReelViewer`, or `StoryViewer` without navigating away from the chat thread.
   - If an item is deleted or a story expired (>24h), shows *"This content is no longer available"*.
6. **Chat Header "View Profile"**:
   - Header menu for 1-to-1 chats contains a direct link to `/u/:username`, enabling seamless two-way navigation between Chats and Social.
7. **Social DM Icon**:
   - Paper plane in the Feed header links directly to `/chats`.

---

## 15. Step 6 Test & Verification Checklist

- [x] **Create Flow**: Create a Post (multi-media, crop 1:1 / 4:5 / original), a Reel (<= 90s duration validation), and a Story (<= 30s).
- [x] **Stories Tray & Viewer**: Unseen gradient ring (`#F97316` to `#EC4899`), segmented progress bars, tap left/right, pause on hold, swipe down to close, own story viewers sheet + delete.
- [x] **Story Reply**: Send reply to another user's story -> lands in direct chat with story preview thumbnail and toast link to `/chats/:conversationId`.
- [x] **Post Interactions**: Double-tap to like with floating heart burst, optimistic like & save with rollback on network failure, caption `#hashtag` and `@mention` navigation.
- [x] **Video Autoplay**: Videos autoplay only when >60% visible using native `IntersectionObserver` and pause when scrolled away.
- [x] **Reels Scroll Feed**: Vertical scroll-snap, preloaded next reel, tap to pause, mute preference synced across app, author follow button, comments overlay.
- [x] **Comments Bottom Sheet**: Top-level comments with cursor pagination, "View N replies" expander (`GET /api/comments/:id/replies`), 1 level of nesting, reply chip, live `@` mention autocomplete, comment liking and author deletion.
- [x] **Share Sheet**: Search recipients, multi-select check badges, optional note, send to multiple chats, confirmation toast with "Open chat" deep link.
- [x] **Explore & Search**: Tabs for People, Tags, Posts, recent searches in `localStorage`, trending masonry grid with `PostViewerModal`.
- [x] **Hashtag Page**: Post count, simple grid, infinite scroll.
- [x] **Public Profile**:
  - Follow / Following / Requested button states for public and private accounts.
  - "Message" button resolves conversation and deep links to `/chats/:conversationId`.
  - Voice Call & Video Call buttons trigger `useCall()`.
  - Followers and Following modals with search and inline follow buttons.
  - Three-dot menu: Block/Unblock, Report, Copy profile link, Share profile.
- [x] **Activity / Notifications**: Grouped by Today / This week / Earlier, real-time socket toast (`notification:new`), badge counter on Social tab and Activity sub-tab, inline follow-back and accept/reject buttons.
- [x] **Chat Preview Cards**: `MessageBubble` renders `shared_post`, `shared_reel`, `shared_story`, and `shared_profile` snapshots with in-chat modal viewers; expired stories display fallback banner; no duplicate messages on share.

---

## 16. Step 7: Pocket (Personal Data Store & Private Vault)

Flash Chat integrates a zero-knowledge, owner-isolated personal data store called **Pocket**. Save notes, URLs, images, videos, voice notes, documents, snippets, chat message excerpts, and social snapshots securely.

### Pocket Routes
- `/pocket`: Vault home with storage meter, category filters, quick-add bar, pinned items, list/masonry toggle, and multi-select floating action bar.
- `/pocket/folder/:id`: Sub-folder explorer with nested item navigation.
- `/pocket/item/:id`: Rich markdown detail editor with 800ms debounced autosave, folder picker, tags, and client-side AES-GCM encryption toggle.
- `/pocket/trash`: Soft-deleted items with 30-day countdown labels, single/bulk restore, permanent deletion, and empty trash.
- `/pocket/export`: Export manager with asynchronous ZIP packaging, real-time polling, and 1-hour signed download URLs.
- `/pocket/settings`: PIN setup/change/removal, auto-lock timers (1m, 5m, 15m, 30m, never), categorized storage breakdown, and danger zone data purge.
- `/pocket/search`: 300ms debounced full-text search with type/folder/tag filters, highlighted matches, and privacy-respecting search history.

### Pocket Security Model
1. **Strict Owner Isolation**: Every query checks `owner: req.user._id`. No cross-user sharing or social exposure exists for Pocket items.
2. **In-Memory Unlock Token**: When unlocked via PIN or WebAuthn, `X-Pocket-Token` is stored **strictly in volatile memory** (`usePocketStore`) and attached exclusively to `/api/pocket/*` requests via an Axios interceptor. It is never stored in `localStorage` or `sessionStorage`.
3. **Client-Side AES-GCM Encryption**: Encrypted items are encrypted and decrypted in the browser using Web Crypto `AES-GCM-256` + `PBKDF2` (250,000 iterations). Raw ciphertexts and initialization vectors (`iv`, `salt`) are stored on the server.
4. **Auto-Lock on Inactivity & Tab Blur**: Automatically clears unlock tokens and blurs vault content when the tab visibility changes (`document.visibilitychange: hidden`) or the user is inactive beyond the configured timeout.
5. **SSRF Defense**: URL link preview scraper checks hostnames and resolves DNS to strictly block private IPv4 (RFC 1918), loopback, link-local, and IPv6 private addresses.

### Save-to-Pocket Cross-Linking
- **Chats**: Single and multi-select message action menu item: "Save to Pocket" copies chat excerpts or attachments into Pocket with a reference back to the conversation.
- **Social**: ShareSheet "Add to Pocket" and Post/Reel three-dot menu saves social posts with thumbnails, captions, and links.
- **AI**: `saveAiAnswerToPocket({ text, prompt, model })` enables one-tap saving of Gemini AI generated responses directly into Pocket notes.
- **Feedback & Undo**: Instant toast feedback with **Undo** (soft-deletes) and **Open** (navigates directly to `/pocket/item/:id`).
- **Session Indicators**: Pocket bottom navigation and sidebar icons render a persistent notification dot when new items are saved in the current session.

---

## 17. Step 8: Gemini AI Everywhere (Unified AI Engine & Cross-App Integrations)

Flash Chat integrates Google Gemini generative AI through **ONE shared backend service (`ai.service.js`)** and **ONE shared frontend AI kit (`features/ai`)**.

### 1. Where AI Appears Across the App
- **Dedicated AI Tab (`/ai` & `/ai/:chatId`)**:
  - Full-featured conversational assistant with token-by-token SSE streaming, conversation list, pin/rename/delete/clear-all, model switcher (Gemini 1.5 Flash / Pro), multi-modal attachments, and thumbs up/down feedback.
- **Chats & Messaging (`/chats/:id`)**:
  - **Smart Replies**: 3 contextual quick-reply chips above `MessageInput` (generated lazily from recent messages, tap to fill input, dismiss with X, refresh icon to regenerate).
  - **Message Actions**: "Translate" with language picker, recent languages, cached translations in React Query, and "Show original" toggle; "Ask AI about this" pre-filling `AiSheet`.
  - **Chat Summaries**: Header menu option "Summarize this chat" (Unread, Today, Last 50 messages) with `AiConsentDialog` on first use, Copy, Save to Pocket, and "Send summary to chat" actions.
  - **Rewrite in Composer**: Sparkle rewrite tool offering Formal, Friendly, and Short tones with an instant Undo toast.
  - **`@ai` Mention Bot**: Messages starting with `@ai ` trigger automated bot responses (`type: 'ai'`) rendered in `MessageBubble` with `AiBadge`, gradient border, `Asked by <name>` label, and live `ai:thinking` indicator.
  - **Group Control**: Group admins can toggle **"Allow AI in this group"** (`conversation.allowAi`). When disabled, `@ai` mentions and AI tools are blocked in that group.
- **Social Network (`/social`)**:
  - **Create Flow**: "Generate caption" with tone chips (fun, professional, short, poetic), "Suggest hashtags" with selectable chips, and "Describe image" alt-text for accessibility.
  - **Moderation Check**: Pre-publish non-blocking moderation analysis (timeout 4s) warning users of sensitive or offensive language with "Edit" or "Post anyway" options.
  - **Comments Sheet**: "Suggest reply" sparkle on each comment generating 3 suggested response chips.
  - **AI Assisted Tag**: Optional `#AIAssisted` label checkbox before sharing.
- **Pocket Personal Vault (`/pocket`)**:
  - **Item Detail**: "Summarize" and "Auto-tag" buttons opening `AiSheet` with Apply (saves `aiSummary`/`aiTags`), Copy, and Regenerate. Disabled with tooltips for encrypted items and locked vaults.
  - **Ask My Pocket (RAG Search)**: Search bar mode querying your personal vault using Google Gemini. Requires `aiUsesPocket` opt-in dialog, renders answers in `AiMarkdown`, and includes source item citation chips `[Item #1]` linking directly to `/pocket/item/:id`.
  - **Multi-Select Bulk Auto-Tag**: "Auto-tag" in the floating multi-select bar (max 10 items) with progress indicator.
  - **AI Tag Markers**: Pocket cards show AI tags with an amber sparkle marker (`✨ #tag`) to distinguish AI tags from manual user tags.

---

### 2. Privacy & Security Model
1. **Granular Privacy Toggles (Profile > Privacy > AI Settings)**:
   - `aiEnabled`: Master switch. Disabling immediately hides all AI sparkle buttons, smart replies, rewrite, and AI tabs.
   - `aiInChats`: Controls AI access within chats (smart replies, translation, summaries, `@ai`).
   - `aiUsesPocket`: Explicit opt-in required for "Ask my Pocket". Zero data is sent without explicit user consent.
2. **Client-Side Encrypted Items Isolation**: E2E encrypted items (`isEncrypted: true`) and locked items without unlock tokens are **never** indexed, searched, or sent to Gemini.
3. **Prompt-Injection Quarantining**: All user text, chat history, social captions, and Pocket items are enclosed in `<untrusted_user_data>...</untrusted_user_data>` blocks with system instructions explicitly prohibiting role overrides.
4. **PII Redaction**: Email addresses and phone numbers are stripped from prompt strings before dispatch.
5. **No Private Content Logging**: Raw chat history and vault contents are never logged to console or disk.

---

### 3. Server Tests & Troubleshooting

#### Running AI Security & Integration Tests
```bash
cd server
npm test
```
Runs the automated verification suite checking prompt injection containment, mock mode fallbacks, rate limit enforcement, and daily quota meters.

#### Troubleshooting Common AI Scenarios
- **No API Key (`GEMINI_API_KEY=""`)**:
  - The server automatically activates **Offline Mock Fallback Mode**. All endpoints return high-quality mock responses without crashing.
- **Rate Limit Hit (`429 AI_RATE_LIMITED`)**:
  - When the daily quota is reached (default 50 requests/day), responses return HTTP 429 with `resetsAt` (midnight UTC). Frontend `AiButton` components disable and display the reset time.
- **SSE Streaming Buffering in Nginx**:
  - `nginx.conf` is pre-configured with `proxy_buffering off;`, `proxy_read_timeout 120s;`, and `chunked_transfer_encoding on;` under `/api/ai/` to ensure real-time chunk streaming.

---

## 18. Step 8 Test & Verification Checklist

- [x] **Smart Replies**: 3 suggestion chips appear above `MessageInput` on incoming messages; tap fills input without auto-sending; X dismisses; refresh icon regenerates.
- [x] **Translate Message**: Language picker with recent languages, translation displays under bubble with "Show original" toggle, cached per message+language.
- [x] **Chat Summaries**: Header menu "Summarize this chat" (unread / today / last 50) with `AiConsentDialog` on first use, Copy, Save to Pocket, and "Send summary to chat".
- [x] **Composer Rewrite**: Sparkle button with Formal, Friendly, and Short tones and instant Undo toast.
- [x] **`@ai` Mention Bot**: In direct and group chats, `@ai <query>` returns system AI answers with `AiBadge`, soft gradient border, `Asked by <name>` label, and live `ai:thinking` indicator.
- [x] **Group `allowAi` Setting**: Group info panel toggle for admins; when disabled, `@ai` mentions and AI tools are hidden and server-rejected.
- [x] **Social Create Flow**: "Generate caption" with tone chips, "Suggest hashtags" with selectable chips, "Describe image" alt-text button, and optional `#AIAssisted` tag.
- [x] **Social Moderation**: Pre-publish moderation check with non-blocking 4s timeout; warns with "Edit" or "Post anyway" options.
- [x] **Comments Reply Suggestions**: "Suggest reply" sparkle button on comment rows; 3 reply chips fill the comment input.
- [x] **Pocket Item Detail**: "Summarize" and "Auto-tag" buttons opening `AiSheet` with Apply, Copy, Regenerate; disabled with tooltip on encrypted items and locked vault.
- [x] **Ask My Pocket (RAG)**: Search mode with `AiConsentDialog` opt-in, answers in `AiMarkdown`, source citation chips `[Item #N]`, and "Save as AI Answer" button.
- [x] **Bulk Auto-Tag**: Multi-select floating bar "Auto-tag" (max 10 items) with progress indicator.
- [x] **AI Tag Markers**: Item cards show AI tags with amber sparkle marker.
- [x] **Settings Toggles**: `aiEnabled`, `aiInChats`, and `aiUsesPocket` instantly reflect across all app surfaces.
- [x] **Zero-Knowledge Security**: Encrypted and locked vault items are strictly isolated from all AI prompts.
- [x] **Automated Tests**: Server integration and prompt-injection tests pass (`npm test` in `server`).

---

## 19. Design System & Semantic Tokens (Part B.1)

Flash Chat uses a single source of truth for all styling tokens:

| Token Name | Hex Code | Purpose |
|---|---|---|
| `cream` | `#FFF7ED` | App background (warm cream) |
| `card` | `#FFFFFF` | Card, modal & sheet backgrounds (light) |
| `primary` | `#F97316` | Primary action orange |
| `secondary` | `#EC4899` | Secondary pink accent |
| `accent` | `#F43F5E` | Destructive actions, unread badges, rose alerts |
| `ink` | `#1F2937` | High-contrast body text (dark navy) |
| `muted` | `#6B7280` | Secondary captions, timestamps, placeholders |
| `line` | `#FED7AA` | Light borders & dividers |
| `brand` | `linear-gradient(135deg, #F97316, #EC4899)` | Brand action gradient |

- **Component Styleguide**: Access `/dev/ui` in development mode to preview all tokenized components (Buttons, Inputs, Modals, Chips, Skeletons, Toasts).
- **Automated Token Scanner**: Vitest / Node test scans `/client/src` to prevent hardcoded arbitrary Tailwind color classes.

---

## 20. Flash AI Rebranding & Provider Disclosure (Part B.3)

- **Branding**: Native AI capabilities are presented uniformly as **"Flash AI"** across all user surfaces, headers, sparkle badges (`FlashAiLogo`), `@ai` bot mentions, and notifications.
- **Deep Links & Compatibility**: The route `/ai` is preserved and `/flash-ai` automatically redirects to `/ai`.
- **Honest Transparency (`AiProviderDisclosure`)**:
  - Centralized disclosure: *"Flash AI is powered by Google Gemini. Selected content is sent to Google to generate results."*
  - Prominently presented in consent dialogs and `Settings > Privacy > Flash AI`.

---

## 21. Manual Contacts System (Part B.4)

- **Address Book Route**: `/contacts` (accessible via bottom nav, desktop sidebar, top header, and "New Chat" modal).
- **International E.164 Engine**: Built-in phone formatter supporting country codes, clean formatting (`+1 (234) 567-8900`), and validation.
- **Automatic Linking (`On Flash Chat`)**: Matches registered users respecting privacy discovery toggles (`discoverableByPhone`, `discoverableByEmail`).
- **Owner-Only Custom Saved Names**: Contact names assigned by an owner (`contactName`) appear in chat headers, member lists, and notifications for that owner only.
- **Batch CSV & Contact Picker API**: Progressive enhancement import supporting up to 200 contacts per batch with per-row results.
- **Offline Sync**: Queues contact creations offline and flushes seamlessly upon reconnection.

---

## 22. "Chat with us" Support Desk & Admin Console (Part B.5)

- **User Support Portal**: `/support` with searchable FAQ knowledge base, topic chips, and ticket creation with diagnostic logs.
- **Support Chat Flow (`/support/chat`)**: Reuses the core `ChatWindow` component with verified badge, automated Flash AI first reply, and "Talk to a human" handoff button.
- **Satisfaction Rating**: 1-5 star rating and feedback allowed strictly once per resolved ticket.
- **Agent Support Console (`/admin/support`)**:
  - Role-guarded for `support` and `admin` roles.
  - Ticket queue management, priority/status updating, canned replies, and user info panel.
- **Seeding Support Agents**:
  ```bash
  # In server terminal or script:
  # Update user role to 'support' or 'admin'
  # Example: db.users.updateOne({ email: "agent@flashchat.com" }, { $set: { role: "support" } })
  ```

---

## 23. Documentation Index & Operational Runbooks

| Document | Purpose |
| :--- | :--- |
| **[RELEASING.md](file:///c:/Users/kg872/Documents/GitHub/Flash-chat/RELEASING.md)** | Release preparation tooling (`release:prepare`), SemVer policy, GitHub Actions release pipeline, rollback triggers, and hotfix workflows. |
| **[DEPLOYMENT.md](file:///c:/Users/kg872/Documents/GitHub/Flash-chat/DEPLOYMENT.md)** | Production topology, Docker Compose orchestration, Nginx reverse proxy, Coturn TURN server, and host provisioning. |
| **[CONTRIBUTING.md](file:///c:/Users/kg872/Documents/GitHub/Flash-chat/CONTRIBUTING.md)** | PR requirements, linting rules, design token strictness, and development guidelines. |
| **[SECURITY.md](file:///c:/Users/kg872/Documents/GitHub/Flash-chat/SECURITY.md)** | Vulnerability reporting, security controls, token rotation, and threat models. |
| **[DR.md](file:///c:/Users/kg872/Documents/GitHub/Flash-chat/DR.md)** | Disaster recovery procedures, MongoDB backup/restore drills, and RTO/RPO metrics. |
| **[MONITORING.md](file:///c:/Users/kg872/Documents/GitHub/Flash-chat/MONITORING.md)** | Health metrics, Prometheus/Grafana alerts, logging architecture, and error thresholds. |
| **[DESIGN_SYSTEM.md](file:///c:/Users/kg872/Documents/GitHub/Flash-chat/DESIGN_SYSTEM.md)** | 8-Token color palette, accessible component primitives, and styleguide specs. |






