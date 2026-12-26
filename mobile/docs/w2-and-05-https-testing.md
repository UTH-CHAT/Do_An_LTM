# W2-AND-05 — Backend HTTPS Configuration & Test Report (Android)

**Task:** `W2-AND-05` — Configure Backend HTTPS URL in `.env` and verify HTTPS connectivity from Mobile Android  
**Owner:** Group 9 (Android)  
**Base Branch:** `dev/mobile` (`183aa4f`)  
**Date:** 2026-12-26

> **Security Note (SEC-10):** Do **not** commit `mobile/.env`, real Cloudflare Tunnel URLs, passwords, or tokens to Git. Placeholders are used throughout this report.

---

## 1. Configuration Verification

| Check | Status | Details |
| --- | --- | --- |
| `.env.example` uses placeholder only | PASS | `mobile/.env.example` uses `https://integration.example.invalid`. |
| `mobile/.env` ignored by Git | PASS | `git check-ignore -v mobile/.env` matches `.gitignore:2:.env`; file is untracked. |
| HTTPS origin validation | PASS | `mobile/src/services/api/config.ts` reads `EXPO_PUBLIC_API_BASE_URL`, enforces `https://` origin (no trailing `/api/v1`), and rejects `localhost`, `127.0.0.1`, `0.0.0.0`, `[::1]`, and `::1`. |
| Mobile request headers | PASS | `mobile/src/services/api/client.ts` sets `X-Auth-Client: mobile`, `credentials: 'omit'`, and strips `Origin` / `Cookie` if supplied. |
| Local `mobile/.env` populated | PASS | Configured with `https://<cloudflare-tunnel-host>` (and matching `wss://<cloudflare-tunnel-host>/ws/v1/realtime`). |

---

## 2. REST API Test Results (via HTTPS Cloudflare Tunnel)

Executed directly against `https://<cloudflare-tunnel-host>` with `X-Auth-Client: mobile` (no `Origin` header):

| Case | Endpoint | Result | Status |
| --- | --- | --- | --- |
| Health check | `GET /actuator/health` | `200 OK` — `{"groups":["liveness","readiness"],"status":"UP"}` | PASS |
| Unauthenticated profile | `GET /api/v1/users/me` | `401 AUTH_TOKEN_INVALID` | PASS |
| Wrong password | `POST /api/v1/auth/login` | `401 INVALID_CREDENTIALS` | PASS |
| Valid login (Account A) | `POST /api/v1/auth/login` | `200 OK` — returned `accessToken` (`expiresIn: 900`), `refreshToken`, `user` (`id: "1"`, `roles: ["STUDENT"]`), `sessionScope: "standard"` | PASS |
| Authenticated profile | `GET /api/v1/users/me` | `200 OK` — returned Account A profile | PASS |
| Token refresh | `POST /api/v1/auth/refresh` | `200 OK` — issued new `accessToken` and `refreshToken` | PASS |
| Logout | `POST /api/v1/auth/logout` | `204 No Content` | PASS |
| Profile after logout | `GET /api/v1/users/me` | `401 SESSION_REVOKED` | PASS |

---

## 3. Android Emulator Test Results

- **Environment:** Android Emulator (`emulator-5554`), Expo Dev Client (`vn.uth.chat`), Metro bundler loaded `mobile/.env` cleanly.
- **Verified flows:**
  - Empty identifier validation renders `"Vui lòng nhập MSSV hoặc tên đăng nhập."`.
  - Unreachable backend host renders `"Không thể kết nối máy chủ. Vui lòng kiểm tra mạng và thử lại."`.
  - Valid login with Account A over HTTPS tunnel navigates to `/(app)/conversations`, calls `GET /api/v1/users/me`, and displays the authenticated user profile subtitle and `Đăng xuất` button.
  - Updated `LoginScreen` UI (PR #66) + auth navigation (PR #68) renders cleanly with full-bleed `#266263` header, visible light status bar icons, and shared `uth-robot-logo.png`.

---

## 4. Remaining / Out-of-Scope Items

- **Physical Android device test:** Pending (emulator verified; test on a real Android phone with the active tunnel URL before final `DONE` sign-off).
- **`EXPO_PUBLIC_STOMP_HOST`:** Still a placeholder (`<stomp-virtual-host>`) — required for WebSocket task (`W2-AND-06` / `W2-IOS-04`), not blocking REST HTTPS (`W2-AND-05`).
- **Pre-existing typecheck note:** `npm run typecheck` reports 4 missing dependency errors in `mobile/src/services/websocket.ts` (`@stomp/stompjs`, `expo-crypto`, `text-encoding`) inherited from PR #58; no errors in `src/services/api/` or `src/modules/auth/`.
