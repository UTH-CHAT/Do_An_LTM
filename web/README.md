# Frontend Web — UTH CHAT

Giao diện trò chuyện nội bộ **UTH CHAT** xây dựng bằng **React + TypeScript + Vite**, bám sát thiết kế 4 cột (Thanh điều hướng UTH màu xanh ngọc `#087b78`, Danh sách trò chuyện, Khung chat, Thông tin nhóm).

## 1. Tính năng giao diện đã có
- **Bố cục 4 cột hoàn chỉnh:** Thanh điều hướng trái (`UTH`), Danh sách trò chuyện (tìm kiếm, lọc `Tất cả` / `Nhóm` / `Cá nhân`), Khung trò chuyện, Panel `Thông tin nhóm` (đóng/mở được, thêm thành viên).
- **Cài đặt Chế độ Sáng / Tối (Dark Mode):** Ấn vào nút **Cài đặt** ở góc dưới thanh trái (hoặc trong menu Avatar / Thông tin nhóm) để mở hộp thoại Cài đặt có **nút gạt bật/tắt Chế độ tối**; lựa chọn được tự động lưu lại trên trình duyệt (`localStorage`).
- **Trạng thái đã xem đặt bên dưới tin nhắn:** Biểu tượng `✓✓ Đã xem` và thời gian gửi của tin nhắn gửi đi hiển thị gọn gàng ngay bên dưới bong bóng tin nhắn.
- **Tương tác mẫu cục bộ:** Gửi tin nhắn mới, chuyển cuộc trò chuyện, lọc/tìm hội thoại, thêm thành viên vào nhóm. *(Dữ liệu hiện là dữ liệu mẫu cục bộ, chưa kết nối Backend Spring Boot).*

## 2. Yêu cầu môi trường
- **Node.js:** `20+` (đã kiểm tra trên `v24.21.0`)
- **npm:** `10+` (đã kiểm tra trên `11.19.0`)

## 3. Cấu hình `.env` kết nối Backend (khi dev)

Theo contract, Web gọi API cùng origin (`/api/v1/...`). Khi chạy `npm run dev`, Vite proxy sẽ chuyển tiếp `/api`, `/actuator` và `/ws` (WebSocket) tới `BACKEND_URL` với `changeOrigin: true` và `secure: true`.

```powershell
# Từ thư mục web/
Copy-Item .env.example .env
```

Mở `web/.env` và điền link HTTPS do Backend Lead cấp qua kênh riêng:

```env
BACKEND_URL=https://<link-backend>
```

Lưu ý:
- Không thêm tiền tố `VITE_` vào `BACKEND_URL` (chỉ Vite dev server đọc biến này).
- **Không commit `web/.env`**, không ghi link thật vào `.env.example`, README hay code.
- Nếu chưa có `web/.env` hoặc chưa điền `BACKEND_URL`, `npm run dev` vẫn chạy bình thường với dữ liệu mẫu và in cảnh báo.
- `npm run build` không phụ thuộc vào `BACKEND_URL`.

Kiểm tra nhanh sau khi chạy `npm run dev`:
- `http://localhost:5173/actuator/health` → `{"status":"UP"}`
- `http://localhost:5173/api/v1/users/me` → HTTP `401` kèm JSON `{"code":"AUTH_TOKEN_INVALID", ...}` (đúng vì chưa đăng nhập)

## 4. Hướng dẫn chạy

```powershell
# 1. Di chuyển vào thư mục web
cd web

# 2. Cài đặt dependencies
npm ci

# 3. Chạy môi trường phát triển
npm run dev
```

Mở trình duyệt tại địa chỉ **http://localhost:5173**.

## 5. Các lệnh khác

| Lệnh | Mục đích |
| :--- | :--- |
| `npm run dev` | Chạy dev server có hot reload tại cổng `5173` |
| `npm run build` | Kiểm tra TypeScript (`tsc -b`) và build production vào `dist/` |
| `npm run preview` | Xem trước bản build production |
| `npm run typecheck` | Kiểm tra kiểu TypeScript |
| `npm run lint` | Kiểm tra chuẩn code bằng ESLint |

## 6. Cấu trúc thư mục

```text
web/
├── .env.example                  # Mẫu biến môi trường cho dev proxy
├── index.html
├── package.json
├── vite.config.ts                # Cấu hình proxy /api, /actuator, /ws khi dev
└── src/
    ├── api/
    │   └── client.ts             # Hàm gọi API tương đối (/api/v1/...) (chưa gắn vào UI)
    ├── components/
    │   ├── Rail.tsx              # Thanh điều hướng trái UTH (#087b78) + nút Cài đặt
    │   ├── ConversationList.tsx  # Danh sách hội thoại, tìm kiếm, lọc
    │   ├── ChatPanel.tsx         # Khung chat (trạng thái đã xem đặt dưới bubble)
    │   ├── GroupDetails.tsx      # Panel thông tin nhóm bên phải
    │   ├── SettingsModal.tsx     # Hộp Cài đặt có nút gạt bật/tắt Chế độ tối
    │   ├── AddMemberModal.tsx    # Modal thêm thành viên
    │   ├── AvatarBadge.tsx       # Avatar nhóm & cá nhân
    │   └── Icons.tsx             # Bộ icon SVG
    ├── data/mockChat.ts          # Dữ liệu mẫu giao diện
    ├── styles/app.css            # Hệ màu Sáng/Tối & bố cục
    ├── App.tsx
    └── main.tsx
```
