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

## Chạy Backend

Cần cài **Java 21** và **Docker Desktop** (bật Docker Desktop trước khi chạy). Từ thư mục gốc của repo, trong PowerShell:

```powershell
Copy-Item infra\.env.example infra\.env
Copy-Item backend\.env.example backend\.env
# Sửa mật khẩu trong hai file .env cho khớp nhau và đặt JWT_SECRET (tối thiểu 32 ký tự)

docker compose -f infra/docker-compose.yml up -d mysql
cd backend
.\mvnw spring-boot:run
```

Khi chạy xong, mở `http://localhost:8080/actuator/health` (kết quả `{"status":"UP"}`) và Swagger UI tại `http://localhost:8080/swagger-ui.html`. Hướng dẫn chi tiết và cách sửa các lỗi hay gặp nằm trong [README của Backend](backend/README.md).

## Cấu trúc repo

| Thư mục | Nội dung |
| --- | --- |
| [`web/`](web/) | Ứng dụng Web với React, TypeScript và Vite |
| [`mobile/`](mobile/) | Ứng dụng Android và iOS dùng chung một bộ code React Native và Expo |
| [`backend/`](backend/) | Backend Spring Boot (Java 21) |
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
| Mobile (Android và iOS) | `dev/mobile` | @manltd0186-ux, @hoangphuc348589-hub |
