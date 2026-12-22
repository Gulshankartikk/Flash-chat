# FlashChat Test Report

Date: 2026-12-22

## Automated Test Results (Executed Locally)

| Suite | Passed | Failed | Skipped | Notes |
|---|---:|---:|---:|---|
| Backend Master Suite (`node server/tests/runAllTests.js`) | 13 suites | 0 | 2 suites | Suites 14–15 skipped (require live Express server on `:5000`); Suite 12 (`phoneChatAndPendingSuite`) skipped DB execution locally (no `mongod`). |
| Phase 1 & 2 Security Regression (`phase1SecurityRegression.test.js`) | 13 tests | 0 | 0 | Covers FC-01..FC-05, FC-10, unique `jti`, `iss`/`aud`/`type`, cross-conversation `replyTo` rejection, blocked direct-chat rejection, socket room eviction, and `turnserver.conf`. |
| Client Test Suite (`node client/tests/runAllClientTests.js`) | 44 tests | 0 | 0 | Security, SW denylist, WCAG contrast, Pocket crypto, E.164, contacts, support, RBAC, offline queue, a11y. |
| Frontend Production Build (`npm --prefix client run build`) | Pass | 0 | 0 | 2467 modules transformed in 8.78s; PWA service worker (`dist/sw.js`) generated. |

## Not Executed in This Environment
- **Live MongoDB E2E & `phoneChatAndPendingSuite`:** `mongod` is not installed locally. Will run automatically in GitHub Actions with MongoDB 7.0 service container.
- **External Providers:** Live Google OAuth, Twilio SMS delivery, Gemini API calls, and real WebRTC/TURN calls were not executed.
- **Network `npm audit`:** Returned empty metadata in the offline sandbox; run `npm --prefix server audit --omit=dev` and `npm --prefix client audit --omit=dev` in CI or an online shell.
