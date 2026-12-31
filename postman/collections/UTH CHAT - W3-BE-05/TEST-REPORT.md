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
| TC17 | User A gửi ảnh | 201 Created | PASS |
| TC18 | User B tải ảnh | 200 OK | PASS |
| TC19 | User C tải ảnh trái quyền | 403 Forbidden | PASS |
| TC20 | Gửi file .exe không được hỗ trợ | 415 Unsupported Media Type | PASS |
| TC21 | Gửi ảnh vượt giới hạn dung lượng | 413 Payload Too Large | PASS |
| TC22 | Gửi tệp thiếu token | 401 Unauthorized | PASS |
| TC23 | Xem lịch sử tin nhắn thiếu token | 401 Unauthorized | PASS |
| TC24 | Tạo nhóm thiếu token | 401 Unauthorized | PASS |
| TC25 | Thêm thành viên vào nhóm | 200 OK | PASS |
| TC26 | Thành viên rời nhóm | 204 No Content | PASS |
| TC27 | Người ngoài nhóm thêm thành viên | 403 Forbidden | PASS |
| TC28 | User C cập nhật READ vào phòng 101 | ERROR - ACCESS_DENIED | PASS |
| TC29 | Đồng bộ 3 tin nhắn bị lỡ qua 2 trang | 200 OK, đủ 3 tin, đúng thứ tự, không trùng lặp | PASS |
| TC30 | User C đồng bộ tin nhắn phòng 101 | 403 Forbidden - ACCESS_DENIED | PASS |

## 4. Tổng hợp kết quả

- Tổng số mục kiểm thử: 30
- Kiểm thử ban đầu (TC01–TC16): 16/16 PASS.
- Kiểm thử bổ sung (TC17–TC30): 14/14 PASS.
- Tổng số mục thành công: 30.
- Số mục thất bại sau khi kiểm thử lại: 0.
- Tỷ lệ đạt: 100%.

TC12 và TC13 là hai bộ kiểm thử tự động,
bao gồm tổng cộng 12 bài kiểm thử Maven.

Kết quả được tổng hợp qua hai đợt kiểm thử
bằng Postman, Maven và WebSocket trên môi trường local,
không phải kết quả của một lần chạy Collection Runner.

## 5. Vấn đề gặp phải

- Access Token hết hạn trong quá trình kiểm thử.
  Đã đăng nhập lại để lấy token mới.
- Kết nối WebSocket bị ngắt.
  Đã kết nối lại và bổ sung heartbeat.
- Request gửi ảnh ban đầu trả về 415 do cấu hình
  form-data chưa đầy đủ. Đã cấu hình lại và kiểm thử thành công.
- TC28 ban đầu trả INVALID_ENVELOPE do messageId
  chưa hợp lệ. Sau khi sử dụng messageId thật,
  Backend trả ACCESS_DENIED đúng mong đợi.
- TC29 ban đầu trả 400 do syncCursor chưa được thiết lập.
  Đã lấy resumeCursor hợp lệ, gửi 3 tin nhắn mới
  và kiểm thử lại thành công.

Các lỗi trên đã được xử lý ở bước thiết lập kiểm thử.
Không thay đổi kết quả mong đợi chỉ để đạt PASS.
Chưa ghi nhận lỗi nghiệp vụ Backend trong phạm vi
các trường hợp đã kiểm thử thành công.

## 6. Kết quả kiểm thử bổ sung theo yêu cầu review

- Gửi và tải tệp (TC17–TC22): 6/6 PASS.
- Xác thực API (TC23–TC24): 2/2 PASS.
- Quản lý thành viên nhóm (TC25–TC27): 3/3 PASS.
- Read Receipt trái quyền (TC28): PASS.
- Đồng bộ tin nhắn bị lỡ (TC29): PASS.
  Khôi phục đủ 3 tin nhắn qua 2 trang,
  đúng thứ tự và không trùng lặp.
- Đồng bộ tin nhắn trái quyền (TC30): PASS.
  User C truy cập phòng 101 bị từ chối với
  HTTP 403 và mã lỗi ACCESS_DENIED.

PR #112 đã được merge vào dev/backend trước
khi thực hiện kiểm thử đồng bộ tin nhắn.

## 7. Lưu ý khi kiểm thử lại

- Sử dụng Backend local và tài khoản seed.
- Đăng nhập lại khi Access Token hết hạn.
- Chọn lại các tệp kiểm thử trong Postman.
- Thực hiện TC25, TC26, TC27 theo đúng thứ tự.
- TC28 sử dụng WebSocket với Node.js.
- TC29 cần lấy cursor trước khi gửi 3 tin nhắn mới,
  sau đó thực hiện đồng bộ qua hai trang.
- TC29 kiểm tra REST API đồng bộ tin nhắn,
  chưa kiểm thử toàn bộ luồng tự động reconnect của client.
- Không đưa mật khẩu, token hoặc file .env lên GitHub.

## 8. Kết luận

Đã hoàn thành 30/30 mục kiểm thử trong phạm vi W3-BE-05
qua hai đợt kiểm thử.

Đã bổ sung các trường hợp theo yêu cầu review
của nhóm trưởng.

Trạng thái: Chờ review lại PR #113.
