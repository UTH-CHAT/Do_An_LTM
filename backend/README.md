# Backend — UTH CHAT (Spring Boot Modular Monolith)

- **Stack:** Java 21 LTS, Spring Boot, Maven Wrapper (`mvnw`), Spring Security, Spring WebSocket (STOMP), Spring Data JPA, Flyway, Redis, Springdoc OpenAPI.
- **Các module chính:**
  - `auth` — Đăng nhập, JWT + Refresh rotation, TOTP MFA (`ADMIN`/`SYSTEM_ADMIN`), thu hồi phiên.
  - `user` — Hồ sơ người dùng, tìm kiếm theo phạm vi chính sách.
  - `conversation` — Hội thoại 1-1/nhóm, thành viên, vai trò.
  - `messaging` — Tin nhắn, reaction, receipt, outbox/Redis PubSub.
  - `attachment` — Kiểm tra MIME (Apache Tika), quét virus (ClamAV), lưu S3-compatible, signed/proxy URL.
  - `signaling` — Trao đổi SDP/ICE, cấp token Coturn & LiveKit.
  - `meeting` — Phòng họp, lịch sử cuộc họp.
  - `workspace` & `task` — Không gian cộng tác, Kanban, checklist.
  - `sync` — Đồng bộ cursor, idempotent UUID.
  - `maintenance` & `administration` — Khung bảo trì `01:00–04:00`, audit log, health check.
