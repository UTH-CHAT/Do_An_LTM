# UTH CHAT

UTH CHAT là đồ án môn Lập trình mạng xây dựng nền tảng giao tiếp và cộng tác nội bộ cho Trường Đại học Giao thông Vận tải TP.HCM (UTH). Web, Android và iOS là ba nền tảng chính, cùng áp dụng phạm vi chức năng và các mức ưu tiên trong SRS v1.9.

## Phạm vi chức năng

- **Cốt lõi (M).** Tài khoản và phân quyền, chat cá nhân và nhóm, chia sẻ ảnh và tài liệu qua HTTPS, gọi thoại/video 1-1, Workspace và danh sách công việc, quản trị và sao lưu.
- **Truyền thông và chịu lỗi (M).** Nhắn tin qua WebSocket, xếp hàng tin khi mất mạng và đồng bộ khi kết nối lại, thử chuyển sang Backend dự phòng dùng chung cơ sở dữ liệu, demo P2P cho tin nhắn văn bản 1-1 qua phiên đã thiết lập.
- **Mở rộng (S).** Họp nhóm qua SFU, lịch và thông báo nền, MFA cho quản trị viên, quét mã độc tệp và mã hóa dữ liệu lưu trữ.

## Cấu trúc repo và trạng thái

| Thư mục | Nội dung hiện có |
| --- | --- |
| [`web/`](web/) | Giao diện Web và các luồng demo bằng React, TypeScript và Vite. |
| [`backend/`](backend/) | README thiết kế Backend theo Modular Monolith với Java 21 và Spring Boot. |
| [`mobile/`](mobile/) | README định hướng ứng dụng Android với React Native, TypeScript và Expo Development Build. |
| [`mobile-ios/`](mobile-ios/) | README định hướng ứng dụng iOS với cùng stack mobile và hướng thiết lập bản dựng qua Xcode hoặc EAS Build. |
| [`infra/`](infra/) | Docker Compose cho môi trường phát triển với MySQL, Redis và MinIO. |
| [`docs/contracts/`](docs/contracts/) | JSON Schema cho bản tin realtime và P2P dùng chung. |
| [`.github/`](.github/) | Cấu hình CODEOWNERS và mẫu Pull Request. |

Backend dự kiến cung cấp REST qua HTTPS, chat realtime và signaling qua WSS/STOMP. Gọi 1-1 dùng WebRTC với STUN/TURN. Họp nhóm qua LiveKit SFU thuộc mức S. Khi `SYSTEM_ADMIN` bật bảo trì, hệ thống sẽ thông báo cho người dùng và chặn đăng nhập, giao dịch mới và lượt tải tệp mới.

## Đóng góp

1. Tạo nhánh riêng và mở Pull Request vào nhánh đích của nhóm để được review trước khi merge. Không push trực tiếp lên `main`.
2. Thống nhất và cập nhật hợp đồng trong [`docs/contracts/`](docs/contracts/) khi chỉnh định dạng bản tin hoặc giao diện API dùng chung.
3. Giữ mật khẩu, token, khóa và file `.env` ngoài Git. Dùng [`infra/.env.example`](infra/.env.example) để xem tên các biến môi trường.
