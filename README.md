# UTH CHAT

Nền tảng giao tiếp và cộng tác nội bộ (Web, Android và iOS) cho Trường Đại học Giao thông Vận tải TP.HCM (UTH) — Đồ án Lập trình mạng (8 tuần, 13 thành viên).

## Kiến trúc tổng quan

- **Kiến trúc ứng dụng:** Modular Monolith (`backend/`), giao tiếp lai **Client–Server / P2P-assisted / Offline-first / HA**.
- **Backend:** Java 21 LTS, Spring Boot, Spring Security (JWT + Argon2id + TOTP MFA), Spring WebSocket (WSS/STOMP), Flyway, MySQL, Redis, S3-compatible storage, Apache Tika + ClamAV.
- **Frontend Web:** React, TypeScript, Vite, Tailwind CSS / shadcn/ui, Zustand, TanStack Query, STOMP.js, Dexie.js (IndexedDB), WebRTC, LiveKit Client SDK.
- **Mobile Android:** React Native, TypeScript, Expo Development Build, Expo SQLite, Expo SecureStore, WebRTC Native SDK, LiveKit React Native SDK.
- **Mobile iOS:** React Native, TypeScript, Expo Development Build, Xcode hoặc EAS Build. Xem [thiết lập iOS](mobile-ios/README.md).
- **Hạ tầng & Mạng:** Docker Compose, Nginx (TLS, rate limit, maintenance gate), Coturn (STUN/TURN), LiveKit SFU.

## Cấu trúc thư mục

```text
PRJ_LTM/
├── .github/          # Pull Request template & CI workflows
├── docs/             # SRS, kiến trúc, hợp đồng API (OpenAPI / AsyncAPI)
│   └── contracts/    # JSON Schema & đặc tả giao thức dùng chung
├── infra/            # Docker Compose, Nginx, Coturn, LiveKit, .env.example
├── backend/          # Java 21 + Spring Boot Modular Monolith
├── web/              # React + TypeScript + Vite (Web Client)
├── mobile/           # React Native + Expo Development Build (Android)
└── mobile-ios/       # React Native + Expo Development Build (iOS)
```

## Quy tắc làm việc nhóm

1. **Không push trực tiếp lên `main`:** Tạo nhánh theo dạng `feat/<module>-<mo-ta>`, `fix/<module>-<mo-ta>`, `docs/<mo-ta>` và mở Pull Request có review của các nhóm liên quan.
2. **Không commit secret (SEC-17):** Mọi mật khẩu, key, token đặt trong `.env` (dựa theo `infra/.env.example`).
3. **Khóa phiên bản:** Mọi thay đổi phiên bản trong `pom.xml`, `package-lock.json`, hoặc `docker-compose.yml` phải qua PR review.
4. **Hợp đồng trước, code sau:** Thay đổi REST API hoặc STOMP/P2P Envelope phải cập nhật trong `docs/contracts/` trước khi merge.
5. **Khung bảo trì cố định:** `01:00–04:00` hằng ngày (UTC+7) chặn toàn bộ endpoint người dùng, media và P2P.
