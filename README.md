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

## Đóng góp

Tạo nhánh riêng cho mỗi thay đổi và mở Pull Request vào nhánh của nhóm để review. Với Android, dùng `dev/mobile-android`. Với iOS, dùng `dev/mobile-ios`. Các thay đổi vào `main` đi qua Pull Request.
