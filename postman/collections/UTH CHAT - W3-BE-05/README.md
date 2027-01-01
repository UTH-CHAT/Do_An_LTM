# UTH CHAT – W3-BE-05

## 1. Mục đích

Kiểm thử các chức năng REST API và giao tiếp
realtime của hệ thống UTH CHAT trong tuần 3.

Người thực hiện: Nguyễn Công Minh.

## 2. Công cụ yêu cầu

- Java 21
- Docker Desktop
- MySQL 8.0
- Postman
- Node.js có hỗ trợ WebSocket
- Maven Wrapper

## 3. Khởi động hệ thống

Khởi động MySQL và cấu hình file .env của Backend
theo môi trường local của người kiểm thử.

Mở Terminal tại thư mục gốc dự án và chạy:

```powershell
cd backend
.\mvnw.cmd spring-boot:run
```

Kiểm tra Backend tại:

http://localhost:8080/actuator/health

Kết quả mong đợi: status UP.

## 4. Kiểm thử bằng Postman

Collection được lưu dưới dạng các file YAML
trong thư mục postman/collections.

Mở thư mục gốc repository phù hợp trong
Postman Local View để sử dụng Collection.

Tên Collection: UTH CHAT - W3-BE-05.

Tạo Environment local với các biến:

| Biến | Giá trị |
|---|---|
| seedPassword | Mật khẩu tài khoản kiểm thử |
| accessTokenA | Để trống |
| accessTokenC | Để trống |
| groupId | Để trống |

Không đưa mật khẩu và Access Token lên GitHub.

Thực hiện theo thứ tự:

1. TC01 – Health Check.
2. TC02 – Login Success.
3. TC03 – Get Conversations Without Token.
4. TC04 – Get Conversations Success.
5. TC05 – Get Message History Success.
6. TC06 – Get Message History Invalid Limit.
7. Setup – Login User C.
8. TC07 – Get Message History Access Denied.
9. TC08 – Create Group Success.
10. TC09 – Verify New Group Visibility.
11. TC10 – Create Group Invalid Name.
12. TC11 – Create Group Invalid Member.

Access Token được lưu tự động sau khi đăng nhập.

Nếu token hết hạn, chạy lại request đăng nhập
của tài khoản tương ứng.

Lưu ý: TC08 có thể tạo thêm nhóm mới trong
database kiểm thử mỗi lần chạy thành công.

## 5. Kiểm thử tự động bằng Maven

Tại thư mục backend, chạy các bộ test hiện có:

### TC12 – Read Receipt Integration Tests

```powershell
.\mvnw.cmd "-Dtest=ReadReceiptIntegrationTests" test
```

Kết quả mong đợi:
- Tests run: 3
- Failures: 0
- Errors: 0
- BUILD SUCCESS

### TC13 – Realtime Controller Tests

```powershell
.\mvnw.cmd "-Dtest=RealtimeControllerTests" test
```

Kết quả mong đợi:
- Tests run: 9
- Failures: 0
- Errors: 0
- BUILD SUCCESS

## 6. Kiểm thử WebSocket

WebSocket URL:

ws://localhost:8080/ws/v1/realtime

Giao thức: STOMP 1.2.

Tài khoản kiểm thử:
- User A: 0000000001
- User C: 0000000003

Đăng nhập bằng API auth/login để nhận Access Token
riêng cho từng tài khoản.

Mở hai Terminal Node.js tương ứng với A và C.

Lưu Access Token của tài khoản tương ứng vào biến
môi trường UTH_WS_TOKEN trước khi chạy Node.js.

Không ghi trực tiếp Access Token vào source code.

Tại mỗi Terminal Node.js, thực hiện:

```javascript
var ws = new WebSocket(
    "ws://localhost:8080/ws/v1/realtime",
    "v12.stomp"
);

ws.addEventListener("message", e => {
    if (e.data.trim()) console.log(e.data);
});

ws.addEventListener("open", () => ws.send(
    "CONNECT\naccept-version:1.2\nhost:localhost\n" +
    "heart-beat:10000,10000\nAuthorization:Bearer " +
    process.env.UTH_WS_TOKEN + "\n\n\0"
));

var heartbeat = setInterval(() => {
    if (ws.readyState === 1) ws.send("\n");
}, 8000);

ws.addEventListener("close", () =>
    clearInterval(heartbeat)
);
```

Sau khi nhận CONNECTED, chạy:

```javascript
ws.send("SUBSCRIBE\nid:sub-1\ndestination:/user/queue/realtime\nack:auto\n\n\0");
```

### TC14 – PING/PONG

Thực hiện tại Terminal A:

```javascript
ws.send("SEND\ndestination:/app/realtime/ping\ncontent-type:application/json\n\n" + JSON.stringify({
    protocolVersion: "1.0",
    type: "PING",
    requestId: require("node:crypto").randomUUID(),
    conversationId: "_control",
    payload: {}
}) + "\0");
```

Kết quả mong đợi: PONG.

### TC15 – Gửi và nhận tin nhắn

Thực hiện tại Terminal A:

```javascript
var msgId = require("node:crypto").randomUUID();

ws.send("SEND\ndestination:/app/realtime/messages\ncontent-type:application/json\n\n" + JSON.stringify({
    protocolVersion: "1.0",
    type: "MESSAGE",
    requestId: require("node:crypto").randomUUID(),
    messageId: msgId,
    conversationId: "103",
    payload: {
        text: "Kiem thu W3-BE-05"
    }
}) + "\0");
```

Kết quả mong đợi:
- User A nhận ACK_SERVER.
- User C nhận MESSAGE.
- Hai sự kiện có cùng messageId.

### TC16 – Read Receipt

Thực hiện tại Terminal C:

```javascript
ws.send("SEND\ndestination:/app/realtime/receipts\ncontent-type:application/json\n\n" + JSON.stringify({
    protocolVersion: "1.0",
    type: "RECEIPT_UPDATE",
    requestId: require("node:crypto").randomUUID(),
    messageId: "THAY_MESSAGE_ID_THUC_TE",
    conversationId: "103",
    payload: {
        status: "READ"
    }
}) + "\0");
```

Thay messageId bằng ID tin nhắn nhận được từ TC15.

Kết quả mong đợi:
- User A nhận RECEIPT_UPDATE.
- status: READ.
- userId: 3.
- messageId khớp với tin nhắn vừa gửi.

Các ID phòng chat và tài khoản ở trên dựa trên
dữ liệu seed của môi trường kiểm thử tuần 3.

## 7. Báo cáo kết quả

Xem chi tiết trong file TEST-REPORT.md.

API gửi và tải tệp sẽ được kiểm thử bổ sung
sau khi W3-BE-08 được hoàn thiện và review.

API đồng bộ tin nhắn cần được xác nhận trạng thái
triển khai trước khi kiểm thử bổ sung.