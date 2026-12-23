# `src/services/api/` — HTTP REST Client dùng chung (Nhóm 9 — W2-AND-05)

- **Phụ trách chính:** Nhóm 9 (Android — Leader `@manltd0186-ux`).
- **Trạng thái hiện tại:** Đã có sẵn nhánh **`origin/feat/W2-AND-03-login`** chứa `client.ts`, `config.ts`, `errors.ts`. Thư mục này cố ý để trống file `.ts` trong PR khung để **không xung đột khi merge `feat/W2-AND-03-login`**.

## Quy tắc bắt buộc
- Đọc base URL từ `process.env.EXPO_PUBLIC_API_BASE_URL` (file `.env`, không commit lên Git).
- Dùng HTTPS link Cloudflare Tunnel được gửi riêng, **không dùng `localhost`**.
- Mọi lỗi API ánh xạ về `ApiError` (`code`, `message`, `requestId`) theo `docs/contracts/openapi.yaml`.
