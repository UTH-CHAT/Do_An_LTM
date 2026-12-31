# Frontend Web — UTH CHAT

Giao diện trò chuyện nội bộ **UTH CHAT** xây dựng bằng **React + TypeScript + Vite**, bám sát thiết kế 4 cột (Thanh điều hướng UTH màu xanh ngọc `#087b78`, Danh sách trò chuyện, Khung chat, Thông tin nhóm).

## 1. Tính năng giao diện đã có
- **Landing Page tại `/`:** Giới thiệu UTH CHAT, tính năng dự kiến, các bước bắt đầu, cộng đồng và FAQ. Có chế độ tối theo hệ điều hành và xem trước ảnh đã chọn trên thiết bị.
- **Bố cục 4 cột hoàn chỉnh:** Thanh điều hướng trái (`UTH`), Danh sách trò chuyện (tìm kiếm, lọc `Tất cả` / `Nhóm` / `Cá nhân`), Khung trò chuyện, Panel `Thông tin nhóm` (đóng/mở được, thêm thành viên).
- **Cài đặt Chế độ Sáng / Tối (Dark Mode):** Ấn vào nút **Cài đặt** ở góc dưới thanh trái (hoặc trong menu Avatar / Thông tin nhóm) để mở hộp thoại Cài đặt có **nút gạt bật/tắt Chế độ tối**; lựa chọn được tự động lưu lại trên trình duyệt (`localStorage`).
- **Trạng thái đã xem đặt bên dưới tin nhắn:** Biểu tượng `✓✓ Đã xem` và thời gian gửi của tin nhắn gửi đi hiển thị gọn gàng ngay bên dưới bong bóng tin nhắn.
- **Tương tác mẫu cục bộ:** Gửi tin nhắn mới, chuyển cuộc trò chuyện, lọc/tìm hội thoại, thêm thành viên vào nhóm. *(Dữ liệu hiện là dữ liệu mẫu cục bộ, chưa kết nối Backend Spring Boot).*

## 2. Yêu cầu môi trường
- **Node.js:** `20+` (đã kiểm tra trên `v24.21.0`)
- **npm:** `10+` (đã kiểm tra trên `11.19.0`)

## 3. Hướng dẫn chạy

```powershell
# 1. Di chuyển vào thư mục web
cd web

# 2. Cài đặt dependencies
npm ci

# 3. Chạy môi trường phát triển
npm run dev
```

Mở **http://localhost:5173** để xem landing page. Chọn **Đăng nhập** hoặc **Tham gia ngay** để vào `/login`.

### Cập nhật nội dung landing page

- Số liệu minh họa, FAQ và các mục điều hướng nằm trong `src/components/landing/landingContent.ts`.
- Đặt URL APK đã được phê duyệt vào `apkUrl` trong `src/components/landing/landingConfig.ts`. Khi để `null`, trang hiển thị thông báo chưa có bản phát hành.
- Ảnh sinh viên trong `src/assets/landing/` là ảnh minh họa có nguồn ghi ở footer. Các ảnh chọn qua giao diện chỉ xem trước trong phiên trên trình duyệt. Thay ảnh mặc định trong mã nguồn khi có tư liệu UTH được phê duyệt.

### Thử màn hình đăng nhập

Màn hình đăng nhập ở `/login`. Chọn đúng loại tài khoản để thử.

| Loại tài khoản | Định danh demo | Mật khẩu demo | Trang đích tạm |
| :--- | :--- | :--- | :--- |
| Sinh viên | `demo123` | `demo123` | `/chat` |
| Quản trị viên | `admin` | `admin123` | `/admin` |

Thử để trống một ô, nhập sai mật khẩu hoặc dùng thông tin demo ở sai loại
tài khoản để xem lỗi tương ứng. Đăng nhập đúng chuyển sang trang đích khi
thanh tiến trình hoàn tất sau khoảng 3,2 giây. Nút **Quay lại đăng nhập**
trong cảnh thành công cho phép xem lại hiệu ứng. Sau khi chuyển trang,
chọn **Đăng xuất** để trở về màn đăng nhập.

Tab Sinh viên dẫn đến cổng thông tin của trường. [Cổng thông tin sinh viên UTH](https://portal.ut.edu.vn/)

Hai hàm trong `src/services/login.ts` mô phỏng phản hồi riêng và nhận tùy
chọn ghi nhớ để tích hợp sau. Trạng thái demo chỉ tồn tại trong bộ nhớ
của trang. Tải lại hoặc mở thẳng trang đích sẽ đưa người dùng về màn đăng
nhập. `/admin` là trang đích để thử luồng điều hướng.

TODO tích hợp gồm hợp đồng HTTPS cho cả hai API, kiểm tra quyền và MFA
quản trị, cơ chế phiên và CSRF nếu dùng cookie, đường dẫn đích chính thức,
luồng khôi phục mật khẩu và bỏ nút quay lại dành cho demo.

Font của màn đăng nhập được phục vụ cùng ứng dụng. Giấy phép SIL Open Font
License nằm trong `public/licenses/`.

## 4. Các lệnh khác

| Lệnh | Mục đích |
| :--- | :--- |
| `npm run dev` | Chạy dev server có hot reload tại cổng `5173` |
| `npm run build` | Kiểm tra TypeScript (`tsc -b`) và build production vào `dist/` |
| `npm run preview` | Xem trước bản build production |
| `npm run typecheck` | Kiểm tra kiểu TypeScript |
| `npm run lint` | Kiểm tra chuẩn code bằng ESLint |

### Kho tệp cục bộ (mục Tệp)

Bản sao của tệp bạn gửi trong Trò chuyện được lưu tại `storage/files/` ở gốc repository và bị xóa thật khi xóa trên giao diện.
Kho chạy cùng `npm run dev` và `npm run preview`, chỉ nhận kết nối từ chính máy đó và chưa có xác thực.
Đặt biến `UTH_FILES_DIR` để đổi thư mục lưu.

Danh sách tệp tách theo tài khoản đăng nhập, nhưng đây chỉ là phân tách hiển thị, không phải kiểm tra quyền.

## 5. Cấu trúc thư mục

```text
web/
├── index.html
├── package.json
├── vite.config.ts
└── src/
    ├── components/
    │   ├── landing/              # Trang giới thiệu, thống kê, FAQ và xem trước ảnh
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
    ├── styles/landing.css        # Giao diện landing page
    ├── App.tsx
    └── main.tsx
```
