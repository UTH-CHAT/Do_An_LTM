# UTH CHAT

Ứng dụng chat và cộng tác nội bộ dành cho Trường Đại học Giao thông Vận tải TP.HCM (UTH), phát triển cho **Web, Android và iOS** trong đồ án môn Lập trình mạng.

## Chạy bản Web

Từ thư mục gốc của repo, chạy các lệnh sau với Node.js và npm đã cài đặt.

```sh
cd web
npm ci
npm run dev
```

Mở `http://localhost:5173` để xem bản Web với dữ liệu mẫu. Hướng dẫn chi tiết nằm trong [README của Web](web/README.md).

## Cấu trúc repo

| Thư mục | Nội dung |
| --- | --- |
| [`web/`](web/) | Ứng dụng Web với React, TypeScript và Vite |
| [`mobile/`](mobile/) | Tài liệu thiết lập Android với React Native và Expo |
| [`mobile-ios/`](mobile-ios/) | Tài liệu thiết lập iOS với React Native và Expo |
| [`backend/`](backend/) | Thiết kế Backend với Java và Spring Boot |
| [`infra/`](infra/) | Docker Compose cho MySQL, Redis và MinIO |
| [`docs/contracts/`](docs/contracts/) | Định dạng bản tin dùng chung |

## Quy trình gửi Pull Request và merge

1. **Tạo nhánh riêng.** Cập nhật nhánh chung của nhóm rồi tạo nhánh `feat/<noi-dung>` hoặc `fix/<noi-dung>` từ đó. Commit và push lên nhánh riêng.
2. **Mở Pull Request vào nhánh của nhóm.** Điền [mẫu PR](.github/pull_request_template.md), mô tả phần đã sửa và cách kiểm tra. Với thay đổi hợp đồng dùng chung, cập nhật tài liệu trong [`docs/contracts/`](docs/contracts/).
3. **Cập nhật hướng dẫn chạy trong cùng PR.** Nếu thay đổi Dockerfile, Docker Compose, cấu hình hoặc dịch vụ làm đổi cách khởi động dự án, cập nhật README tổng với lệnh chạy từ thư mục gốc, các bước chuẩn bị cấu hình và đường dẫn tới hướng dẫn chi tiết. Ghi cổng dịch vụ, migration hoặc cách xem log trong README của thư mục liên quan khi cần.
4. **Review rồi merge.** Xử lý hết yêu cầu sửa và xung đột, chạy build/test phù hợp và chờ các kiểm tra GitHub bắt buộc đạt nếu có. Leader hoặc người được phân quyền merge vào nhánh nhóm sau khi PR có ít nhất một approval từ reviewer liên quan.
5. **Tích hợp vào `main`.** Khi nhánh nhóm sẵn sàng, mở PR từ nhánh đó vào `main` để PM review trước khi merge. Không push trực tiếp lên `main`.

| Nhóm | Nhánh chung | Người review |
| --- | --- | --- |
| Web | `dev/web` | @VietVyIT |
| Backend | `dev/backend` | @UTH-CHAT/team-1-web-backend |
| Android | `dev/mobile-android` | @manltd0186-ux |
| iOS | `dev/mobile-ios` | @hoangphuc348589-hub |
