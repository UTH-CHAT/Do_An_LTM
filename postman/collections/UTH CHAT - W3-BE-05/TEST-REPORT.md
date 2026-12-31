# Báo cáo kiểm thử API – W3-BE-05

## 1. Thông tin chung

- Dự án: UTH CHAT
- Môn học: Lập trình mạng
- Người thực hiện: Nguyễn Công Minh
- Mã nhiệm vụ: W3-BE-05
- Thời gian kiểm thử: 30/12/2026 – 31/12/2026
- Nhánh backend kiểm thử: dev/backend
- Trạng thái: Chờ review

## 2. Môi trường kiểm thử

- Hệ điều hành: Windows 11
- Backend: Spring Boot
- Java: 21
- Database: MySQL 8.0
- Docker Desktop
- Postman
- Node.js
- Maven
- Base URL: http://localhost:8080

## 3. Kết quả kiểm thử

| ID | Nội dung kiểm thử | Kết quả mong đợi | Trạng thái |
|---|---|---|---|
| TC01 | Health Check | 200 OK, status UP | PASS |
| TC02 | Đăng nhập thành công | 200 OK, Access Token | PASS |
| TC03 | Lấy danh sách phòng chat không có token | 401 Unauthorized | PASS |
| TC04 | Lấy danh sách phòng chat hợp lệ | 200 OK | PASS |
| TC05 | Lấy lịch sử tin nhắn | 200 OK | PASS |
| TC06 | Tham số limit không hợp lệ | 400 Bad Request | PASS |
| TC07 | Đọc tin nhắn khi không thuộc phòng chat | 403 Forbidden | PASS |
| TC08 | Tạo nhóm chat thành công | 201 Created | PASS |
| TC09 | Thành viên nhìn thấy nhóm mới | 200 OK | PASS |
| TC10 | Tạo nhóm với tên không hợp lệ | 400 Bad Request | PASS |
| TC11 | Tạo nhóm với thành viên không tồn tại | 404 Not Found | PASS |
| TC12 | ReadReceiptIntegrationTests | 3/3 tests thành công | PASS |
| TC13 | RealtimeControllerTests | 9/9 tests thành công | PASS |
| TC14 | WebSocket PING/PONG | Nhận sự kiện PONG | PASS |
| TC15 | Gửi và nhận tin nhắn realtime | ACK_SERVER và MESSAGE | PASS |
| TC16 | Xác nhận đã đọc tin nhắn | RECEIPT_UPDATE, READ | PASS |

## 4. Tổng hợp kết quả

- Số mục kiểm thử trong kế hoạch hiện tại: 16
- Thành công: 16
- Thất bại sau lần kiểm thử cuối: 0
- Tỷ lệ đạt trong kế hoạch hiện tại: 100%

TC12 và TC13 là hai bộ kiểm thử tự động,
bao gồm tổng cộng 12 bài kiểm thử Maven.

Kết quả được ghi nhận từ quá trình chạy Postman,
Maven và WebSocket trên môi trường local.

## 5. Vấn đề gặp phải

- Access Token hết hạn trong quá trình kiểm thử.
- Kết nối WebSocket bị ngắt.
- Đã xử lý bằng cách đăng nhập lại, kết nối lại
  WebSocket và bổ sung heartbeat.
- Các trường hợp trên chưa được xác định là lỗi
  nghiệp vụ của Backend.

## 6. Nội dung chờ kiểm thử bổ sung

- API gửi và tải tệp: Chờ W3-BE-08 hoàn thiện
  và được review.
- API đồng bộ tin nhắn: Cần xác nhận trạng thái
  triển khai trên phiên bản Backend mới.

Các nội dung chưa kiểm thử không được tính
vào kết quả PASS ở trên.

## 7. Kết luận

Các chức năng đã kiểm thử trong phạm vi hiện tại
đều đạt kết quả mong đợi.

Collection sử dụng biến môi trường cho mật khẩu
và Access Token, không chủ đích lưu thông tin
xác thực thật trong request.

Kết quả cần được reviewer kiểm tra lại trước
khi xác nhận hoàn thành nhiệm vụ.