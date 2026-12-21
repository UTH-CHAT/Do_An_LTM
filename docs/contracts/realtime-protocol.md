# Realtime Protocol — UTH CHAT

**DRAFT / PROPOSED · Tuần 2 · NOT IMPLEMENTED · NOT TESTED**

Nguồn yêu cầu là SRS §2, §3.2, §3.6, §6–§8 và kế hoạch tuần 2. Hồ sơ này dùng chung cho Backend, Web, Android và iOS. Tuần 2 chốt kết nối, thông điệp văn bản mẫu và xác nhận lưu trên server. `ACK_PERSISTED` được mô tả cho kênh P2P ở mốc sau. Các tên endpoint, destination, payload và tham số vận hành là đề xuất chờ duyệt.

## Kết nối và phân quyền

| Điều kiện | Quy tắc dự thảo |
| --- | --- |
| Transport | WebSocket qua `wss://<backend-host>/ws/v1/realtime`, STOMP 1.2 qua WebSocket subprotocol `v12.stomp`, UTF-8. Environment cấp hostname và STOMP virtual host. Native WebSocket, chưa cam kết SockJS. |
| CONNECT | Client gửi `accept-version:1.2`, `host:<stomp-host>`, `heart-beat:10000,10000`, `Authorization:Bearer <access-jwt>`. Mở socket chỉ thiết lập transport. Backend yêu cầu CONNECT trong 10 giây. |
| CONNECTED | Chỉ trả sau khi xác minh access JWT và phiên/tài khoản. Frame gồm `version:1.2` và `heart-beat:10000,10000`. Client mới bắt đầu SUBSCRIBE/SEND sau CONNECTED. |
| Xác thực | Dùng header STOMP trên CONNECT cho cả Web và Mobile. Backend gắn Principal từ phiên đã xác thực, kiểm tra chữ ký và claims theo REST contract. Không truyền JWT trong URL. Quá hạn, bị thu hồi phiên hoặc khóa tài khoản thì chặn giao dịch mới và đóng socket. |
| SUBSCRIBE | `destination:/user/queue/realtime`, `id:realtime-1`, `ack:auto`. Chỉ cho subscribe queue người dùng hiện tại. Sau SUBSCRIBE, gửi PING và chờ PONG khớp trên queue riêng trước khi SEND tin. Spring simple broker dùng cho tuần 2 không hỗ trợ STOMP RECEIPT. |
| SEND | Tin văn bản gửi đến `/app/realtime/messages`, PING đến `/app/realtime/ping`. Dùng `content-type:application/json`. Client chỉ SEND hai đích này. Backend kiểm tra ánh xạ destination/type. |
| Phân quyền | Mỗi SEND xác minh trạng thái phiên, hội thoại hoạt động và membership hiện hành. Mỗi lần phát, Backend chỉ định tuyến tới người có quyền ở thời điểm gửi, kể cả khi họ vẫn giữ subscription cũ. Không mở topic hội thoại công khai. Vai trò ADMIN/SYSTEM_ADMIN không cấp quyền đọc hội thoại riêng. |
| Kích thước | Tối đa 4.000 Unicode code point cho `payload.text` và 32 KiB UTF-8 cho JSON body trước parse. Phải có ít nhất một ký tự khác khoảng trắng. Giới hạn frame WebSocket ở tầng transport cần đủ phần header cho body hợp lệ. Không chuyển tệp qua WebSocket. |
| Origin | Chỉ chấp nhận Origin Web khớp danh sách origin triển khai, kiểm ngay từ handshake. Native có thể không có Origin và vẫn phải xác thực CONNECT. Thay Origin không thay thế xác thực. |
| DISCONNECT | Chủ động gửi STOMP DISCONNECT rồi đóng socket khi client đã gửi frame. Backend dọn subscription khi WebSocket đóng. Tuần 2 không chờ RECEIPT. Khi logout, đóng socket cục bộ và gọi API thu hồi phiên. |

Ví dụ biểu diễn frame CONNECT và CONNECTED. Dấu `<NUL>` đại diện byte kết thúc frame theo STOMP.

```text
CONNECT
accept-version:1.2
host:<stomp-host>
heart-beat:10000,10000
Authorization:Bearer <access-jwt>

<NUL>
```

```text
CONNECTED
version:1.2
heart-beat:10000,10000

<NUL>
```

CONNECT sai hoặc hết hạn trước xác thực trả STOMP ERROR rồi đóng socket nếu transport còn khả dụng. Từ chối truy cập destination hoặc vi phạm transport nghiêm trọng cũng có thể đóng bằng STOMP ERROR. Frame lỗi chỉ chứa mã hoặc thông báo chung. Khi auth hết hạn, client chỉ refresh qua REST rồi mở kết nối mới. Sai quyền cố định cần dừng retry. Lỗi nghiệp vụ của một SEND hợp lệ về transport trả JSON `ERROR` trên queue riêng và có thể giữ kết nối.

## Vòng đời phiên và timestamp

- Backend liên kết mỗi socket với sid, userId và hạn của Access JWT. Khi hết hạn, chặn SEND/fanout và đóng socket; client refresh qua REST, CONNECT lại với Access JWT mới và đợi PONG trước khi tiếp tục.
- Logout thu hồi sid đang dùng. Đặt lại mật khẩu, đổi mật khẩu theo chính sách dự thảo hoặc khóa tài khoản thu hồi mọi phiên cũ, dừng giao dịch/fanout và chủ động đóng socket tương ứng sau commit. Kiểm tra trạng thái phiên khi nhận và trước khi phát; phát tín hiệu thu hồi liên instance nếu môi trường chạy nhiều instance.
- Khi bị thu hồi do logout/reset/khóa, client dừng vòng reconnect với phiên cũ, xóa credential và cache theo tài khoản, rồi trở lại màn đăng nhập. Không dùng refresh, OTP hay Reset Token trong STOMP CONNECT.
- Timestamp trên wire dùng ISO 8601 UTC, hậu tố Z. Mốc sentAt/storedAt/persistedAt giữ ngữ nghĩa hiện tại.

## Heartbeat và reconnect

- Hai phía đàm phán STOMP heartbeat theo giá trị lớn hơn giữa mức gửi và mức nhận tương ứng, nếu cả hai khác 0. Gửi LF khi không có frame khác đến hạn. Với 10 giây hai chiều, đề xuất phát hiện mất kết nối sau 20 giây không nhận dữ liệu. Heartbeat STOMP độc lập với JSON `PING`/`PONG`. Dùng PING để kiểm tra queue đã sẵn sàng, tối đa một probe mỗi giây và tối đa 10 giây mỗi kết nối. Nếu chưa có PONG, đóng socket và áp dụng reconnect. Backend xử lý SUBSCRIBE trước PING trong cùng session; bật giữ thứ tự inbound theo phiên bản Spring đang dùng.
- Reconnect dùng backoff có jitter. Mốc SRS là 1–30 giây, tối đa 5 lần mỗi đợt. Lấy JWT còn hiệu lực, CONNECT lại và SUBSCRIBE lại và đợi PONG trước khi gửi tin. Nếu hết access JWT, refresh một lần theo cơ chế tuần tự của REST. Khi refresh hết hiệu lực, quay lại đăng nhập.
- Tin chưa có `ACK_SERVER` giữ `LOCAL_PENDING`. Khi được phép thử lại, sinh `requestId` mới theo lần gửi và giữ nguyên `messageId`, hội thoại, nội dung. Sau khi hết 5 lần, giữ Pending để người dùng tiếp tục. Không tự retry lỗi quyền, lỗi dữ liệu hoặc xung đột ID. Timeout chờ ACK đề xuất 10 giây, chờ PM duyệt.
- Tuần 2 chỉ gửi lại tin outbound chưa được xác nhận. Khôi phục lịch sử hoặc bù sự kiện inbox bị bỏ lỡ cần API đọc theo cursor, nằm trong backlog. Socket mới phải dùng phiên hiện hành và không kế thừa quyền từ socket cũ.

## Envelope và event

Dùng [schema Envelope](asyncapi-envelope.schema.json). `protocolVersion` là chuỗi `"1.0"`. `requestId` là UUID theo lần gửi và được echo trong ACK, PONG hoặc ERROR nếu đọc được. Khi bản tin hỏng và không lấy được UUID, server tự cấp UUID, client dùng log đối chiếu và không gán lỗi đó tùy ý vào một tin đang chờ. `messageId` là UUID do client tạo một lần, ánh xạ `client_msg_id` trong ERD. `conversationId` cho tin/ACK là chuỗi của `conversation_id` từ server. `_control` dành cho lỗi và probe, không phải ID hội thoại. Tin gửi vào chỉ được chứa `text`; server thêm `senderId` và `sentAt` khi phát.

| Event ứng dụng | Chiều và điều kiện | Ưu tiên |
| --- | --- | --- |
| `MESSAGE` | Client → Backend tại `/app/realtime/messages`; Backend → các thành viên nhận hợp lệ qua queue riêng sau khi lưu. Thiết bị người gửi nhận ACK trên session yêu cầu. Fanout sang thiết bị khác của cùng sender chờ đặc tả. | M / tuần 2 |
| `ACK_SERVER` | Backend → session gửi, chỉ sau commit MySQL. Replay hợp lệ trả cùng kết quả đã lưu với requestId của lần thử mới. | M / tuần 2 |
| `ACK_PERSISTED` | Peer nhận → peer gửi qua RTCDataChannel, sau khi lưu bền vững tại peer. Backend từ chối loại này qua STOMP. | M / mốc P2P sau tuần 2 |
| `ERROR` | Backend → session gửi qua queue riêng. Trả `code`, thông báo an toàn và `retryable`. `retryAfterSeconds` có khi rate limit. | M / tuần 2 |
| `PING` / `PONG` | Client → `/app/realtime/ping`, Backend → session đó. Cùng `requestId`, `payload: {}`, không có `messageId`. | M / tuần 2 |

Backend xác thực quyền trước kiểm tra trùng và kiểm tra membership còn hiệu lực trong đường ghi để tránh gửi song song với thao tác loại thành viên. Kiểm tra `client_msg_id` có unique ở DB. Nếu cùng UUID, sender, hội thoại và nội dung nguyên văn, chỉ có một dòng tin nhắn, client nhận ACK từ kết quả đã lưu. Nếu bất kỳ thành phần nào khác, trả `MESSAGE_ID_CONFLICT` hoặc lỗi quyền tương ứng và không tiết lộ bản ghi cũ. Hai request song song dùng cùng quy tắc. Thành viên nhận gộp sự kiện trùng theo `messageId`. Một commit DB có thể thành công dù fanout thất bại. Chống mất sự kiện giữa commit và publish cần transactional outbox hoặc cơ chế phục hồi tương đương, nằm trong backlog. ACK vẫn chỉ phản ánh kết quả lưu.

### Trạng thái và xác nhận

| Mốc | Điều kiện cho phép đổi trạng thái |
| --- | --- |
| Server nhận frame | Kết nối/transport xử lý frame. Việc SEND thành công không đổi trạng thái `LOCAL_PENDING`. |
| `SENT_SERVER` | Client nhận JSON `ACK_SERVER` khớp `messageId` sau commit. `storedAt` dùng timestamp lưu lần đầu, không khẳng định thời điểm commit chính xác đến mili giây. |
| `SENT_P2P` | Peer báo `ACK_PERSISTED` sau lưu bền vững. Vẫn cần đồng bộ lên Backend ở mốc P2P. |
| `DELIVERED` | Chỉ khi có receipt người nhận hợp lệ theo `RECEIPT_UPDATE` sau này. Server phát sự kiện hoặc STOMP giao frame không tự sinh receipt người dùng. |
| `READ` | Chỉ khi có receipt đọc của người nhận. Với nhóm, receipt từng thành viên; quy tắc tổng hợp UI chờ duyệt. Không suy ra từ ACK hoặc timestamp. |

`RECEIPT_UPDATE` giữ trong Envelope gốc. Tuần 2 chưa mở destination receipt hoặc ghi DB receipt. Các ví dụ receipt phía dưới chỉ minh họa sự khác biệt giữa đã nhận và đã đọc. Đặc tả cursor, timezone/resume chính thức, call signaling, P2P signaling, attachment, tìm kiếm, reaction và quản lý hội thoại ở backlog.

### Ví dụ JSON

Client → server, SEND `MESSAGE`:

```json
{
  "protocolVersion": "1.0",
  "type": "MESSAGE",
  "requestId": "b1b9c7a4-feb7-447f-b12e-313e2e61cd29",
  "messageId": "658504f1-53d7-4b08-a24d-43299013ff58",
  "conversationId": "101",
  "payload": {"text": "Chào nhóm UTH 👋"}
}
```

Server → người nhận, `MESSAGE` sau commit:

```json
{
  "protocolVersion": "1.0",
  "type": "MESSAGE",
  "requestId": "b1b9c7a4-feb7-447f-b12e-313e2e61cd29",
  "messageId": "658504f1-53d7-4b08-a24d-43299013ff58",
  "conversationId": "101",
  "payload": {"text": "Chào nhóm UTH 👋", "senderId": "42", "sentAt": "2026-12-21T08:30:00Z"}
}
```

Server → người gửi, `ACK_SERVER`:

```json
{
  "protocolVersion": "1.0",
  "type": "ACK_SERVER",
  "requestId": "b1b9c7a4-feb7-447f-b12e-313e2e61cd29",
  "messageId": "658504f1-53d7-4b08-a24d-43299013ff58",
  "conversationId": "101",
  "payload": {"storedAt": "2026-12-21T08:30:00Z"}
}
```

Peer → peer, `ACK_PERSISTED` cho cuộc hội thoại 1-1, ví dụ cho backlog:

```json
{
  "protocolVersion": "1.0",
  "type": "ACK_PERSISTED",
  "requestId": "7a03edf3-f237-4b21-a909-199bed46c89a",
  "messageId": "81d7dc70-6f2c-4a0e-83b0-872780e56c97",
  "conversationId": "102",
  "payload": {"persistedAt": "2026-12-21T08:32:00Z"}
}
```

Server → người gửi, `ERROR` kèm requestId của lần gửi lỗi:

```json
{
  "protocolVersion": "1.0",
  "type": "ERROR",
  "requestId": "e72a015c-0768-49d4-a012-848ddc7f6d70",
  "conversationId": "_control",
  "payload": {"code": "ACCESS_DENIED", "message": "Không thể gửi tin vào hội thoại này.", "retryable": false}
}
```

Client → server, `PING`:

```json
{
  "protocolVersion": "1.0",
  "type": "PING",
  "requestId": "377fd36e-4f16-4c06-8b63-4295d41cdb82",
  "conversationId": "_control",
  "payload": {}
}
```

Server → client, `PONG`:

```json
{
  "protocolVersion": "1.0",
  "type": "PONG",
  "requestId": "377fd36e-4f16-4c06-8b63-4295d41cdb82",
  "conversationId": "_control",
  "payload": {}
}
```

Ví dụ receipt `DELIVERED` (backlog, chỉ theo Envelope gốc):

```json
{
  "protocolVersion": "1.0",
  "type": "RECEIPT_UPDATE",
  "requestId": "192bf2da-7777-4a46-8b1b-21f7636a4b33",
  "messageId": "658504f1-53d7-4b08-a24d-43299013ff58",
  "conversationId": "101",
  "payload": {"status": "DELIVERED", "userId": "43", "occurredAt": "2026-12-21T08:30:01Z"}
}
```

Ví dụ receipt `READ` (backlog, chỉ theo Envelope gốc):

```json
{
  "protocolVersion": "1.0",
  "type": "RECEIPT_UPDATE",
  "requestId": "f2d2ed29-063c-425e-8866-5145d5331bc4",
  "messageId": "658504f1-53d7-4b08-a24d-43299013ff58",
  "conversationId": "101",
  "payload": {"status": "READ", "userId": "43", "occurredAt": "2026-12-21T08:31:00Z"}
}
```

## Lỗi ứng dụng

| Code | Ý nghĩa | Xử lý |
| --- | --- | --- |
| `INVALID_ENVELOPE`, `UNSUPPORTED_VERSION`, `UNSUPPORTED_TYPE` | JSON/shape sai hoặc version/type chưa được hỗ trợ trên destination. | Dừng retry, kiểm tra client và hợp đồng. |
| `MESSAGE_TOO_LARGE` | Vượt 32 KiB hoặc giới hạn ký tự. | Giảm nội dung. Tầng transport có thể đóng kết nối nếu vượt giới hạn frame. |
| `ACCESS_DENIED` | Hội thoại không tồn tại, đã giải thể hoặc người gửi không còn quyền. | Không tự gửi lại. |
| `MESSAGE_ID_CONFLICT` | UUID đã gắn với bản ghi có sender, hội thoại hoặc nội dung khác. | Dừng tự retry và đối chiếu tin cục bộ. |
| `RATE_LIMITED` | Quá tốc độ cho phép. | Đợi ít nhất `retryAfterSeconds` rồi áp dụng backoff. |
| `TEMPORARY_FAILURE` | Không xác nhận được kết quả lưu hoặc backend tạm lỗi. | Giữ Pending và thử lại với cùng UUID trong giới hạn. |
| `MAINTENANCE` | Giao dịch mới bị chặn trong bảo trì. | Giữ Pending, chỉ gửi lại khi xác nhận dịch vụ đã mở. |

Nguồn kỹ thuật [STOMP 1.2](https://stomp.github.io/stomp-specification-1.2.html), [Spring STOMP token authentication](https://docs.spring.io/spring-framework/reference/web/websocket/stomp/authentication-token-based.html), [Spring simple broker và giới hạn STOMP receipt](https://docs.spring.io/spring/reference/7.0/web/websocket/stomp/handle-broker-relay.html), [thứ tự nhận frame trong Spring](https://docs.spring.io/spring-framework/reference/web/websocket/stomp/ordered-messages.html).
