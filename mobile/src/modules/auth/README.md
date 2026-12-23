# `src/modules/auth/` — Đăng nhập & quản lý phiên (Nhóm 9 — W2-AND-03)

- **Phụ trách chính:** Nhóm 9 (Android — Leader `@manltd0186-ux`).
- **CODEOWNERS:** `/mobile/src/modules/auth/ @manltd0186-ux`.
- **Trạng thái hiện tại:** Đã có sẵn nhánh **`origin/feat/W2-AND-03-login`** chứa `LoginScreen.tsx`, `authService.ts`, `tokenStorage.ts`, `types.ts`, `index.ts`. Thư mục này cố ý để trống file `.ts/.tsx` trong PR khung để **không xung đột khi merge `feat/W2-AND-03-login`**.

## Quy tắc bắt buộc
- Header `X-Auth-Client: mobile` và **không gửi header `Origin`**.
- `accessToken` **luôn** chỉ giữ trong RAM.
- `rememberMe: false` → `refreshToken` chỉ giữ trong RAM, không ghi SecureStore.
- `rememberMe: true` → `refreshToken` lưu trong `expo-secure-store`.
- Khi đăng xuất → xóa toàn bộ token cục bộ, đóng WebSocket và gọi `POST /api/v1/auth/logout` (nếu có).
