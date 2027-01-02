# Realtime Protocol — UTH CHAT

**Contract v0.4 · protocolVersion 1.0 · Tuần 2 và profile sau tuần 2 · NOT IMPLEMENTED · NOT TESTED**

Nguồn yêu cầu là SRS §2, §3.2, §3.6, §6–§8 và kế hoạch tuần 2. Hồ sơ này dùng chung cho Backend, Web, Android và iOS. Tuần 2 chốt kết nối, thông điệp văn bản mẫu và xác nhận lưu trên server. `ACK_PERSISTED` được mô tả cho kênh P2P ở mốc sau. Các tên endpoint, destination, payload và tham số vận hành là đề xuất chờ duyệt.

## Kết nối và phân quyền

| Điều kiện | Quy tắc dự thảo |
| --- | --- |
| Transport | WebSocket qua `wss://<backend-host>/ws/v1/realtime`, STOMP 1.2 qua WebSocket subprotocol `v12.stomp`, UTF-8. Environment cấp hostname và STOMP virtual host. Native WebSocket, chưa cam kết SockJS. |
| CONNECT | Client gửi `accept-version:1.2`, `host:<stomp-host>`, `heart-beat:10000,10000`, `Authorization:Bearer <access-jwt>`. Mở socket chỉ thiết lập transport. Backend yêu cầu CONNECT trong 10 giây. |
| CONNECTED | Chỉ trả sau khi xác minh access JWT và phiên/tài khoản. Frame gồm `version:1.2` và `heart-beat:10000,10000`. Client mới bắt đầu SUBSCRIBE/SEND sau CONNECTED. |
| Xác thực | Dùng header STOMP trên CONNECT cho cả Web và Mobile. Backend gắn Principal từ phiên đã xác thực, kiểm tra chữ ký và claims theo REST contract. Không truyền JWT trong URL. Quá hạn, bị thu hồi phiên hoặc khóa tài khoản thì chặn giao dịch mới và đóng socket. |
| SUBSCRIBE | `destination:/user/queue/realtime`, `id:realtime-1`, `ack:auto`. Chỉ cho subscribe queue người dùng hiện tại. Sau SUBSCRIBE, gửi PING và chờ PONG khớp trên queue riêng trước khi SEND tin. Spring simple broker dùng cho tuần 2 không hỗ trợ STOMP RECEIPT. |
| SEND | Tin văn bản gửi đến `/app/realtime/messages`, PING đến `/app/realtime/ping`, đánh dấu đã đọc (`RECEIPT_UPDATE`) đến `/app/realtime/receipts`, bản tin gọi 1-1 đến `/app/realtime/calls` (chưa triển khai). Dùng `content-type:application/json`. Client chỉ SEND các đích này. Backend kiểm tra ánh xạ destination/type. |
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

CONNECT sai hoặc hết hạn trước xác thực trả STOMP ERROR rồi đóng socket nếu transport còn khả dụng. Từ chối truy cập destination hoặc vi phạm transport nghiêm trọng cũng có thể đóng bằng STOMP ERROR. Khi còn transport, STOMP ERROR dùng header x-uth-error-code với mã ổn định ACCESS_TOKEN_EXPIRED, SESSION_REVOKED, SESSION_UNAVAILABLE, ACCESS_DENIED, MAINTENANCE hoặc TEMPORARY_FAILURE. Không đưa credential vào frame. Socket có thể mất mà không nhận ERROR. Khi auth hết hạn, client chỉ refresh qua REST rồi mở kết nối mới. Sai quyền cố định cần dừng retry. Lỗi nghiệp vụ của một SEND hợp lệ về transport trả JSON `ERROR` trên queue riêng và có thể giữ kết nối.

## Vòng đời phiên và timestamp

- Backend liên kết mỗi socket với sid, userId và hạn của Access JWT. Phiên maintenance không được CONNECT. Khi hết hạn, chặn SEND/fanout và đóng socket; client refresh qua REST, CONNECT lại với Access JWT mới và đợi PONG trước khi tiếp tục.
- Logout thu hồi sid đang dùng. Đặt lại mật khẩu, đổi mật khẩu theo chính sách dự thảo hoặc khóa tài khoản thu hồi mọi phiên cũ, dừng giao dịch/fanout và chủ động đóng socket tương ứng sau commit. Kiểm tra trạng thái phiên khi nhận và trước khi phát; phát tín hiệu thu hồi liên instance nếu môi trường chạy nhiều instance.
- Khi bị thu hồi do logout/reset/khóa, client dừng vòng reconnect với phiên cũ, xóa credential và cache theo tài khoản, rồi trở lại màn đăng nhập. Không dùng refresh, OTP hay Reset Token trong STOMP CONNECT.
- Timestamp trên wire dùng ISO 8601 UTC, hậu tố Z. Mốc sentAt/storedAt/persistedAt giữ ngữ nghĩa hiện tại.

## Heartbeat và reconnect

- Hai phía đàm phán STOMP heartbeat theo giá trị lớn hơn giữa mức gửi và mức nhận tương ứng, nếu cả hai khác 0. Gửi LF khi không có frame khác đến hạn. Với 10 giây hai chiều, ngưỡng phát hiện silent drop đề xuất là 20 giây. Ngưỡng này được đo riêng, không dùng để chứng minh đạt mục tiêu readiness 10 giây. Heartbeat STOMP độc lập với JSON `PING`/`PONG`. Dùng PING để kiểm tra queue đã sẵn sàng, tối đa một probe mỗi giây và tối đa 10 giây mỗi kết nối. Nếu chưa có PONG, đóng socket và áp dụng reconnect. Backend xử lý SUBSCRIBE trước PING trong cùng session; bật giữ thứ tự inbound theo phiên bản Spring đang dùng.
- Reconnect dùng backoff có jitter. Mốc SRS là 1–30 giây, tối đa 5 lần mỗi đợt. Đang gọi video thì phải nối lại trong 30 giây, xem [Gọi video 1-1](#gọi-video-1-1). Lấy JWT còn hiệu lực, CONNECT lại và SUBSCRIBE lại và đợi PONG trước khi gửi tin. Nếu hết access JWT, dùng coordinator single-flight của REST. Khi refresh bị xác nhận không còn hợp lệ và không có credential mới, yêu cầu đăng nhập lại. Timeout, mất mạng, 429, 503 hoặc 5xx giữ phiên.
- Tin chưa có `ACK_SERVER` giữ `LOCAL_PENDING`. Khi được phép thử lại, sinh `requestId` mới theo lần gửi và giữ nguyên `messageId`, hội thoại, nội dung. Sau khi hết 5 lần, giữ Pending để người dùng tiếp tục. Không tự retry lỗi quyền, lỗi dữ liệu hoặc xung đột ID. Timeout chờ ACK đề xuất 10 giây, chờ PM duyệt.
- Tuần 2 chỉ gửi lại tin outbound chưa được xác nhận. Khôi phục lịch sử hoặc bù sự kiện inbox bị bỏ lỡ cần API đọc theo cursor, nằm trong backlog. Socket mới phải dùng phiên hiện hành và không kế thừa quyền từ socket cũ.

## Envelope và event

Dùng [schema Envelope](asyncapi-envelope.schema.json). `protocolVersion` là chuỗi `"1.0"`. `requestId` là UUID theo lần gửi và được echo trong ACK, PONG hoặc ERROR nếu đọc được. Khi bản tin hỏng và không lấy được UUID, server tự cấp UUID, client dùng log đối chiếu và không gán lỗi đó tùy ý vào một tin đang chờ. `messageId` là UUID do client tạo một lần, ánh xạ `client_msg_id` trong ERD. `conversationId` cho tin/ACK là chuỗi của `conversation_id` từ server. `_control` dành cho lỗi và probe, không phải ID hội thoại. Tin gửi vào chỉ được chứa `text`; server thêm `senderId` và `sentAt` khi phát.

| Event ứng dụng | Chiều và điều kiện | Ưu tiên |
| --- | --- | --- |
| `MESSAGE` | Client → Backend tại `/app/realtime/messages`; Backend → các thành viên nhận hợp lệ qua queue riêng sau khi lưu, bao gồm cả các tab/thiết bị khác đang hoạt động của chính người gửi (loại trừ `sessionId` vừa gửi để không trùng với `ACK_SERVER`). Session gửi chỉ nhận `ACK_SERVER` trên session yêu cầu. Client cần xử lý `MESSAGE` có `payload.senderId` trùng người dùng hiện tại và gộp trùng theo `messageId`. | M / tuần 2 (đa tab/thiết bị: tuần 3, W3-BE-03) |
| `ACK_SERVER` | Backend → session gửi, chỉ sau commit MySQL. Replay hợp lệ trả cùng kết quả đã lưu với requestId của lần thử mới. | M / tuần 2 |
| `ACK_PERSISTED` | Peer nhận → peer gửi qua RTCDataChannel, sau khi lưu bền vững tại peer. Backend từ chối loại này qua STOMP. | M / mốc P2P sau tuần 2 |
| `ERROR` | Backend → session gửi qua queue riêng. Trả `code`, thông báo an toàn và `retryable`. `retryAfterSeconds` có khi rate limit. | M / tuần 2 |
| `PING` / `PONG` | Client → `/app/realtime/ping`, Backend → session đó. Cùng `requestId`, `payload: {}`, không có `messageId`. | M / tuần 2 |
| `RECEIPT_UPDATE` | Client → `/app/realtime/receipts` với `payload: {"status": "READ"}`. Backend kiểm quyền thành viên, kiểm tin thuộc hội thoại, tiến `conversation_members.last_read_seq` một cách đơn điệu (idempotent) và commit DB trước khi phát tới các thành viên còn lại (và các tab/thiết bị khác của người đọc, loại trừ session vừa gửi) kèm `userId` và `occurredAt` do server gắn. | M / tuần 3 (W3-BE-06) |
| `FRIENDSHIP_UPDATE` | Backend → các phiên đang hoạt động của người dùng liên quan qua `/user/queue/realtime`, chỉ sau khi commit DB thành công cho các thao tác REST `/api/v1/friends/**`. Client không gửi event này qua STOMP; mọi thay đổi đều đi qua REST. Dùng `conversationId: "_control"`, không có `messageId`. | M / tuần 4 (W4-BE-01) |
| `CALL_INVITE`, `CALL_ACCEPT`, `CALL_OFFER`, `CALL_ANSWER`, `ICE_CANDIDATE`, `CALL_END`, `CALL_RESUME`, `CALL_STATE` | Gọi video 1-1. Client → `/app/realtime/calls`, riêng `CALL_STATE` chỉ do Backend gửi. Dùng id phòng làm `conversationId`, không có `messageId`. Xem [Gọi video 1-1](#gọi-video-1-1). | M / tuần 4 (W4-BE-04, chưa triển khai) |

Backend xác thực quyền trước kiểm tra trùng và kiểm tra membership còn hiệu lực trong đường ghi để tránh gửi song song với thao tác loại thành viên. Kiểm tra `client_msg_id` có unique ở DB. Nếu cùng UUID, sender, hội thoại và nội dung nguyên văn, chỉ có một dòng tin nhắn, client nhận ACK từ kết quả đã lưu. Nếu bất kỳ thành phần nào khác, trả `MESSAGE_ID_CONFLICT` hoặc lỗi quyền tương ứng và không tiết lộ bản ghi cũ. Hai request song song dùng cùng quy tắc. Thành viên nhận gộp sự kiện trùng theo `messageId`. Một commit DB có thể thành công dù fanout thất bại. Chống mất sự kiện giữa commit và publish cần transactional outbox hoặc cơ chế phục hồi tương đương, nằm trong backlog. ACK vẫn chỉ phản ánh kết quả lưu.

### Trạng thái và xác nhận

| Mốc | Điều kiện cho phép đổi trạng thái |
| --- | --- |
| Server nhận frame | Kết nối/transport xử lý frame. Việc SEND thành công không đổi trạng thái `LOCAL_PENDING`. |
| `SENT_SERVER` | Client nhận JSON `ACK_SERVER` khớp `messageId` sau commit. `storedAt` dùng timestamp lưu lần đầu, không khẳng định thời điểm commit chính xác đến mili giây. |
| `SENT_P2P` | Peer báo `ACK_PERSISTED` sau lưu bền vững. Vẫn cần đồng bộ lên Backend ở mốc P2P. |
| `DELIVERED` | Chỉ khi có receipt người nhận hợp lệ theo `RECEIPT_UPDATE` sau này. Server phát sự kiện hoặc STOMP giao frame không tự sinh receipt người dùng. |
| `READ` | Chỉ khi có receipt đọc của người nhận. Với nhóm, receipt từng thành viên; quy tắc tổng hợp UI chờ duyệt. Không suy ra từ ACK hoặc timestamp. |

`RECEIPT_UPDATE` giữ trong Envelope gốc. Tuần 2 chưa mở destination receipt hoặc ghi DB receipt. Các ví dụ receipt phía dưới chỉ minh họa sự khác biệt giữa đã nhận và đã đọc. Cursor và resume dùng profile sau tuần 2. Signaling theo mục [Gọi video 1-1](#gọi-video-1-1). Attachment và quản lý hội thoại triển khai theo mốc trong MODULE_PROFILES.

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

Client → server, SEND `RECEIPT_UPDATE` tới `/app/realtime/receipts` (tuần 3, W3-BE-06):

```json
{
  "protocolVersion": "1.0",
  "type": "RECEIPT_UPDATE",
  "requestId": "f2d2ed29-063c-425e-8866-5145d5331bc4",
  "messageId": "658504f1-53d7-4b08-a24d-43299013ff58",
  "conversationId": "101",
  "payload": {"status": "READ"}
}
```

Server → các thành viên (và tab/thiết bị khác của người đọc, trừ session vừa gửi), `RECEIPT_UPDATE`:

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

Server → người dùng liên quan, `FRIENDSHIP_UPDATE` trên `/user/queue/realtime` (tuần 4, W4-BE-01):

```json
{
  "protocolVersion": "1.0",
  "type": "FRIENDSHIP_UPDATE",
  "requestId": "9c3a7d1e-4b2f-4e6a-9d1c-8a7b6c5d4e3f",
  "conversationId": "_control",
  "payload": {
    "action": "REQUEST_RECEIVED",
    "requestId": "15",
    "actorId": "1",
    "user": {
      "id": "1",
      "identifier": "0000000001",
      "displayName": "Sinh viên A"
    },
    "occurredAt": "2027-01-02T07:50:00Z"
  }
}
```

| `payload.action` | Nguồn REST API | Người nhận sự kiện | Giá trị `payload.requestId` |
| --- | --- | --- | --- |
| `REQUEST_RECEIVED` | `POST /api/v1/friends/requests` | Các phiên đang hoạt động của người nhận lời mời (`receiver`) và các tab/thiết bị khác của người gửi (`sender`) | ID lời mời vừa tạo |
| `REQUEST_ACCEPTED` | `POST /api/v1/friends/requests/{requestId}/accept` | Các phiên đang hoạt động của cả người gửi và người nhận | ID lời mời vừa chấp nhận |
| `REQUEST_REJECTED` | `POST /api/v1/friends/requests/{requestId}/reject` | Các phiên đang hoạt động của cả người gửi và người nhận | ID lời mời vừa từ chối |
| `REQUEST_CANCELLED` | `DELETE /api/v1/friends/requests/{requestId}` | Các phiên đang hoạt động của người nhận và các tab/thiết bị khác của người gửi | ID lời mời vừa hủy |
| `FRIEND_REMOVED` | `DELETE /api/v1/friends/{friendUserId}` | Các phiên đang hoạt động của cả hai phía | `null` |

Quy tắc phía client cho `FRIENDSHIP_UPDATE`:
- `payload.user` luôn là thông tin của **người còn lại** trong mối quan hệ so với người nhận event (để UI cập nhật danh sách/badge mà không bắt buộc gọi lại REST ngay).
- `FRIENDSHIP_UPDATE` chỉ phát sau khi giao dịch DB đã commit; không phát khi thao tác REST thất bại.
- Sự kiện live là best-effort (tương tự fanout `MESSAGE`, outbox nằm trong backlog). Khi reconnect hoặc khi mở lại màn hình Bạn bè, client gọi `GET /api/v1/friends`, `GET /api/v1/friends/requests?direction=incoming&status=PENDING` và `GET /api/v1/friends/requests?direction=outgoing&status=PENDING` để đồng bộ trạng thái chính xác.
- **Migration DB (W4-BE-01):** Đã chốt sử dụng migration **`V10`** với hai bảng `friend_requests` và `friendships`.

## Gọi video 1-1

**W4-BE-04 · Chưa triển khai, chưa kiểm thử.** Mục này chỉ là hợp đồng để backend, web và mobile làm theo. Payload theo [call.schema.json](payloads/call.schema.json), cả bản tin theo `callInbound` và `callOutbound` trong [Envelope](asyncapi-envelope.schema.json).

### Phạm vi và quy ước

- Chỉ gọi trong phòng `DIRECT` khi cả hai còn là thành viên. `media` là `VIDEO` hoặc `AUDIO`, cố định suốt cuộc gọi. Không gọi nhóm.
- Client gửi mọi bản tin gọi tới `/app/realtime/calls`, nhận ở `/user/queue/realtime`. `conversationId` là id phòng. Không có `messageId`.
- `callId` do server tạo. `deviceId` là UUID chữ thường do client tạo khi mở trang hoặc mở app, **chỉ giữ trong bộ nhớ**: kết nối lại WebSocket thì giữ nguyên, tải lại trang thì tạo mới. Không lưu vào `sessionStorage` vì nhân đôi tab sẽ chép cả giá trị đó.
- `CALL_STATE` là trạng thái đúng nhất. Với một `callId`, trạng thái chỉ đi tới (`RINGING` → `ACCEPTED` → `ENDED`), client bỏ qua bản tin đi lùi.
- "Thiết bị đang giữ cuộc gọi" gồm người dùng, `deviceId` và socket hiện tại của thiết bị đó. Người gọi có từ lúc `CALL_INVITE`, người nhận có từ lúc `CALL_ACCEPT`.
- `deviceId` không phải mật khẩu. Nó chỉ phân biệt các tab của **cùng một người dùng**; quyền luôn dựa trên phiên đăng nhập và người tham gia. Client không được gửi `deviceId` của tab khác. Server không gửi `deviceId` của người này cho người kia.
- Trạng thái nằm trong bộ nhớ của một máy chủ backend. **Khởi động lại backend thì mọi cuộc gọi kết thúc**, không có `CALL_STATE` báo trước. Client kết nối lại, gửi `CALL_RESUME`, nhận `CALL_NOT_FOUND` thì đóng cuộc gọi.

| Mốc thời gian | Giá trị | Ai tính |
| --- | --- | --- |
| Đổ chuông tối đa | 45 giây từ lúc tạo cuộc gọi, không dừng khi ai đó rớt mạng | Server |
| Chờ nối lại | 30 giây từ lúc server thấy socket đóng, tính riêng cho từng thiết bị đang giữ | Server |
| Nối hình tiếng lần đầu | 20 giây từ lúc client nhận `ACCEPTED` **lần đầu**, mỗi bên tự tính. Nhận lại `ACCEPTED` không đặt lại đồng hồ | Client |
| Nhớ cuộc gọi đã kết thúc, chỉ để trả lời `CALL_END` gửi lại | 5 phút | Server |

### Bảng bản tin

| Bản tin | Ai gửi, khi nào | Payload | Ai nhận |
| --- | --- | --- | --- |
| `CALL_INVITE` | Người gọi, để bắt đầu | `media`, `deviceId` | Server, trả `CALL_STATE` |
| `CALL_ACCEPT` | Người nhận bấm nghe, lúc `RINGING` | `callId`, `deviceId` | Server, trả `CALL_STATE` |
| `CALL_OFFER` | Chỉ người gọi, sau `ACCEPTED` | `callId`, `deviceId`, `negotiationId`, `sdp` | Thiết bị đang giữ phía người nhận |
| `CALL_ANSWER` | Chỉ người nhận, sau khi có offer | `callId`, `deviceId`, `negotiationId`, `sdp` | Thiết bị đang giữ phía người gọi |
| `ICE_CANDIDATE` | Hai thiết bị đang giữ, gửi dần từng cái | `callId`, `deviceId`, `negotiationId`, `candidate` (`null` là đã hết) | Thiết bị đang giữ phía kia |
| `CALL_END` | Một trong hai bên, để hủy, từ chối hoặc tắt máy | `callId`, `deviceId`, `reason` tùy chọn, chỉ nhận `FAILED` | Server, trả `CALL_STATE` |
| `CALL_RESUME` | Thiết bị đang giữ, sau khi WebSocket kết nối lại | `callId`, `deviceId` | Server, trả `CALL_STATE` |
| `CALL_STATE` | **Chỉ server** | Xem dưới | Xem dưới |

Khi chuyển `CALL_OFFER`, `CALL_ANSWER`, `ICE_CANDIDATE`, server bỏ `deviceId` và giữ nguyên phần còn lại, kể cả `requestId`. Server không lưu SDP, ICE: bên kia đang rớt mạng thì bản tin mất, hai bên thương lượng lại sau khi nối lại.

**Trường của `CALL_STATE`:**

| Trường | Ý nghĩa |
| --- | --- |
| `callId`, `state`, `media`, `callerId`, `calleeId`, `startedAt` | Luôn có. Tên người gọi lấy từ danh sách phòng theo `conversationId`. |
| `activeDeviceId` | Luôn có. Là `deviceId` đang giữ cuộc gọi **ở phía người nhận bản tin**, nên A và B nhận giá trị khác nhau. `null` khi phía đó chưa có thiết bị nào nghe. |
| `ringExpiresAt` | Chỉ có khi `RINGING`. Dùng để hiện đếm ngược, server mới quyết định hết giờ. |
| `acceptedAt` | Có khi `ACCEPTED`, và khi `ENDED` nếu cuộc gọi đã từng được nghe. |
| `endedAt`, `reason` | Chỉ có khi `ENDED`. |

**Ai nhận `CALL_STATE`:**

- Mỗi lần đổi trạng thái: mọi tab và thiết bị đang kết nối của cả hai người. Riêng `BUSY` chỉ gửi cho tab vừa gửi `CALL_INVITE`.
- `CALL_RESUME` thành công: chỉ hai thiết bị đang giữ cuộc gọi (lúc đổ chuông chỉ có người gọi).
- Gửi lại `CALL_INVITE`, `CALL_ACCEPT`, `CALL_END` mà không đổi trạng thái: chỉ tab vừa gửi.
- `requestId` là của bản tin gây ra thay đổi. Thay đổi do hết giờ, rớt mạng hoặc thu hồi phiên thì server tạo UUID mới.

**Client biết mình phải làm gì bằng cách so `activeDeviceId` với `deviceId` của mình:**

| `state` | Điều kiện | Việc của client |
| --- | --- | --- |
| `RINGING` | `calleeId` là mình | Đổ chuông |
| `RINGING` | `callerId` là mình, `activeDeviceId` trùng | Hiện "đang gọi". Nếu người dùng đã bỏ lần gọi này thì gửi `CALL_END` |
| `ACCEPTED` | `activeDeviceId` trùng | Mình đang giữ cuộc gọi. Người gọi tạo offer, người nhận chờ offer |
| `RINGING` (là người gọi) hoặc `ACCEPTED` | `activeDeviceId` khác | Nơi khác đang giữ. Tắt chuông, đóng màn hình gọi, không mở mic, camera |
| `ENDED` | Đang hiện đúng `callId` đó | Dừng chuông, tắt mic, camera, đóng kết nối WebRTC, hiện lý do |
| `ENDED`, `BUSY` | `requestId` trùng `CALL_INVITE` đang chờ trả lời | Chỉ đóng lần gọi đi đó: tắt mic, camera đã mở cho nó, báo bận. Không đụng cuộc gọi khác đang đổ chuông hoặc đang giữ |

### Trạng thái và lý do kết thúc

Server tự suy ra `reason`. Client chỉ được báo `FAILED`, mọi giá trị khác trong `CALL_END` là `INVALID_ENVELOPE`.

| Từ | Sự kiện | Sang | `reason` |
| --- | --- | --- | --- |
| Chưa có | `CALL_INVITE`, cả hai đang rảnh | `RINGING` | |
| Chưa có | `CALL_INVITE`, một trong hai đang bận | `ENDED` | `BUSY` |
| `RINGING` | `CALL_ACCEPT` đầu tiên của người nhận | `ACCEPTED` | |
| `RINGING` | `CALL_END` từ thiết bị đang giữ của người gọi | `ENDED` | `CANCELLED` |
| `RINGING` | `CALL_END` từ bất kỳ thiết bị nào của người nhận | `ENDED` | `REJECTED` |
| `RINGING` | Đủ 45 giây, kể cả khi người nhận offline | `ENDED` | `MISSED` |
| `ACCEPTED` | `CALL_END` từ một trong hai thiết bị đang giữ | `ENDED` | `HANGUP` |
| `RINGING`, `ACCEPTED` | `CALL_END` kèm `reason: FAILED`, từ thiết bị có quyền gửi `CALL_END` ở trạng thái đó | `ENDED` | `FAILED` |
| `RINGING`, `ACCEPTED` | Thiết bị đang giữ rớt mạng quá 30 giây | `ENDED` | `DISCONNECTED` |
| `RINGING`, `ACCEPTED` | Phiên đăng nhập của thiết bị đang giữ bị logout hoặc thu hồi | `ENDED` ngay | `DISCONNECTED` |
| `RINGING`, `ACCEPTED` | Server thấy một bên không còn là thành viên hoặc tài khoản bị khóa | `ENDED` ngay | `DISCONNECTED` |

`ENDED` là trạng thái cuối. Người nhận chưa nghe thì chưa có thiết bị đang giữ, nên rớt mạng hay logout lúc đổ chuông không kết thúc cuộc gọi.

**Giữ chỗ.** Mỗi người chỉ có một cuộc gọi `RINGING` hoặc `ACCEPTED`, tính trên mọi thiết bị.

- Kiểm tra và giữ chỗ cho **cả hai người trong một bước nguyên tử**. Đổi trạng thái, hủy hẹn giờ và giải phóng chỗ cũng vậy. Một khóa chung cho phần gọi là đủ vì chỉ có một máy chủ.
- Trong bước nguyên tử đó, xét hạn 45 giây và 30 giây theo đồng hồ server **trước** khi xét bản tin. Đã quá hạn thì kết thúc cuộc gọi trước, dù hàm hẹn giờ chưa kịp chạy. Cả hai cùng quá hạn thì lấy hạn đến sớm hơn.
- Còn trong hạn thì việc tới trước thắng. Hẹn giờ 45 giây chạy sau khi đã `ACCEPTED`, hoặc hẹn giờ 30 giây chạy sau khi đã nối lại, thì không làm gì.
- Giải phóng chỗ trước khi gửi `ENDED`, để client gọi lại được ngay. Gửi `CALL_STATE` theo đúng thứ tự đổi trạng thái.
- `BUSY` có `callId` riêng nhưng không giữ chỗ.

### Gọi thành công

```mermaid
sequenceDiagram
    participant A as A, trang gọi
    participant S as Server
    participant B1 as B, trang gọi
    participant B2 as B, tab khác
    Note over A: Bấm Gọi, mở mic (và camera nếu VIDEO), lấy ice-servers
    A->>S: CALL_INVITE (media, deviceId)
    S-->>A: CALL_STATE RINGING
    S-->>B1: CALL_STATE RINGING
    S-->>B2: CALL_STATE RINGING
    Note over B1: Bấm Nghe, mở mic (và camera nếu VIDEO), lấy ice-servers
    B1->>S: CALL_ACCEPT (callId, deviceId)
    S-->>A: CALL_STATE ACCEPTED
    S-->>B1: CALL_STATE ACCEPTED, activeDeviceId là B1
    S-->>B2: CALL_STATE ACCEPTED, activeDeviceId là B1
    Note over B2: Tắt chuông, đóng màn hình gọi
    A->>S: CALL_OFFER (negotiationId 1)
    S-->>B1: CALL_OFFER
    B1->>S: CALL_ANSWER (negotiationId 1)
    S-->>A: CALL_ANSWER
    A->>S: ICE_CANDIDATE, từng cái rồi null
    S-->>B1: ICE_CANDIDATE
    B1->>S: ICE_CANDIDATE, từng cái rồi null
    S-->>A: ICE_CANDIDATE
    Note over A,B1: Hình tiếng đi thẳng hoặc qua TURN
    A->>S: CALL_END
    S-->>A: CALL_STATE ENDED, HANGUP
    S-->>B1: CALL_STATE ENDED, HANGUP
    S-->>B2: CALL_STATE ENDED, HANGUP
```

### SDP và ICE

- Người gọi tạo offer khi nhận `ACCEPTED` có `activeDeviceId` trùng mình. Offer đầu có `negotiationId` là 1, mỗi offer sau tăng 1. Server chấp nhận số nhảy cóc, vì offer trước có thể đã mất cùng socket cũ. Answer và ICE của cả hai bên mang đúng số của offer đó.
- Mỗi bên gửi SDP của mình trước rồi mới gửi ICE. Nhận ICE khi chưa có remote description thì giữ lại, đặt xong mới thêm vào. Bỏ ICE có `negotiationId` cũ.
- `candidate` là kết quả `RTCIceCandidate.toJSON()`. Trình duyệt báo `event.candidate` là `null` thì gửi `candidate: null`. Candidate có chuỗi rỗng thì không gửi. Nhận `null` thì không cần làm gì thêm.
- Server xử lý theo `negotiationId` hiện tại của cuộc gọi, ban đầu là 0. Xét cột `CALL_STATE_CONFLICT` trước, rồi cột bỏ qua, còn lại mới chuyển tiếp:

| Nhận | Chuyển tiếp khi | Bỏ qua, không báo lỗi | `CALL_STATE_CONFLICT` |
| --- | --- | --- | --- |
| `CALL_OFFER` | Số lớn hơn số hiện tại, sau đó lưu số mới | Số nhỏ hơn hoặc bằng | Người gửi là người nhận cuộc gọi |
| `CALL_ANSWER` | Số bằng số hiện tại và chưa có answer | Số nhỏ hơn, hoặc đã có answer | Số lớn hơn, hoặc người gửi là người gọi |
| `ICE_CANDIDATE` | Số bằng số hiện tại và server đã nhận SDP của chính bên gửi trong lượt này | Số nhỏ hơn, hoặc bên gửi đã báo hết (`null`) trong lượt này | Số lớn hơn, hoặc số bằng số hiện tại mà bên gửi chưa gửi SDP của lượt này |

- Cả ba loại chỉ hợp lệ khi `ACCEPTED` và đến từ đúng socket đang gắn với thiết bị đang giữ. Trái điều này là `CALL_STATE_CONFLICT`. Lỗi này không kết thúc cuộc gọi.
- Trùng `requestId` với một bản tin SDP, ICE đã chuyển trong cùng cuộc gọi thì bỏ qua. Server nhớ 256 `requestId` gần nhất của mỗi bên.
- Hết 20 giây (xem bảng mốc thời gian) mà hình tiếng chưa nối được lần nào thì client gửi `CALL_END` kèm `reason: FAILED`. Bên nào hết giờ trước thì báo trước. Đã nối được một lần thì bỏ hẹn giờ này. Không tính bằng cách so `acceptedAt` với đồng hồ máy, vì đồng hồ hai máy có thể lệch.
- Hình tiếng mất giữa chừng mà WebSocket vẫn còn: người gọi tạo offer mới với `iceRestart: true`. Vẫn không được thì người dùng tự tắt máy, kết quả là `HANGUP`.

### Các trường hợp cần xử lý

**Từ chối, hủy, tắt máy.** Gửi `CALL_END`, không cần `reason`. Trang đang giữ cuộc gọi bị đóng thì cố gửi `CALL_END` ở sự kiện `pagehide`. Không gửi kịp thì server chờ 30 giây rồi `DISCONNECTED`.

- Gửi lại `CALL_END` cho cuộc gọi vừa kết thúc: server trả `ENDED` với lý do ban đầu, không đổi gì. Quá 5 phút thì trả `CALL_NOT_FOUND`, client coi như đã kết thúc.
- `CALL_END` chỉ cần đúng người dùng và `deviceId`, không cần `CALL_RESUME` trước. Lúc `ACCEPTED`, hoặc khi người gọi hủy lúc `RINGING`, mà `deviceId` không phải thiết bị đang giữ thì trả `CALL_STATE_CONFLICT`. Nhờ vậy tab khác bấm từ chối chậm không cắt cuộc gọi vừa được nghe.

**Nhỡ.** Người nhận offline vẫn chờ đủ 45 giây. Người nhận mở app trong lúc đó thì gọi `GET /api/v1/calls/current` để thấy cuộc gọi đang đổ chuông.

**Bận.** Người gọi nhận `ENDED`, `BUSY`. Người đang bận không nhận gì. Người gọi đang có cuộc gọi ở nơi khác cũng nhận `BUSY`. A và B gọi nhau cùng lúc thì cuộc tới trước được giữ, cuộc sau `BUSY`; người bị `BUSY` vẫn thấy cuộc gọi đến của bên kia.

**Nghe ở hai nơi cùng lúc.** `CALL_ACCEPT` tới trước thắng. Nơi thua nhận `CALL_STATE_CONFLICT` và `CALL_STATE` `ACCEPTED` với `activeDeviceId` của nơi kia, thứ tự không đảm bảo. Nơi thua tắt mic, camera và **không** gửi `CALL_END`. Thiết bị đã thắng gửi lại `CALL_ACCEPT` thì nhận lại `CALL_STATE`.

**Gửi `CALL_INVITE` mà không thấy trả lời.** Client **không tự gửi lại**, vì cuộc gọi có thể vừa bị từ chối và gửi lại sẽ làm bên kia đổ chuông lần nữa. Sau 10 giây, hoặc ngay khi vừa kết nối lại, gọi `GET /api/v1/calls/current`:

| Kết quả | Việc của client |
| --- | --- |
| `activeDeviceId` là mình | Gửi `CALL_RESUME` rồi theo `CALL_STATE` |
| `RINGING`, `calleeId` là mình | Bỏ màn hình gọi đi, hiện cuộc gọi đến (hai bên gọi nhau cùng lúc) |
| Cuộc gọi khác, nơi khác đang giữ | Bỏ màn hình gọi đi, báo đang có cuộc gọi ở nơi khác |
| `null` | Báo chưa gọi được, để người dùng tự bấm gọi lại |

Người dùng bấm gọi lại là một `CALL_INVITE` mới. Nếu cùng người, phòng, `deviceId` và cuộc gọi cũ vẫn đang `RINGING` thì server trả cuộc gọi cũ, giữ `media` cũ và gắn socket mới như `CALL_RESUME`. Client đang giữ một cuộc gọi thì bỏ qua `BUSY` của `callId` khác.

**Rớt mạng rồi nối lại.** WebSocket đóng khi access token hết hạn (tối đa 15 phút) nên mọi client gọi phải làm bước này.

1. Giữ nguyên `RTCPeerConnection`, hình tiếng có thể vẫn chạy. Refresh token nếu cần và kết nối lại ngay, lần đầu trong khoảng 1 giây. Trong 30 giây này không dùng khoảng chờ dài của backoff chung.
2. CONNECT, SUBSCRIBE, chờ PONG, rồi gửi `CALL_RESUME` với `callId` và `deviceId` cũ.
3. Server kiểm đúng người dùng, `callId`, `deviceId` thì gắn socket mới, hủy hẹn giờ 30 giây của thiết bị đó và gửi `CALL_STATE` cho hai thiết bị đang giữ. Socket cũ bị gỡ ngay, kể cả khi server chưa thấy nó đóng; nó đóng sau đó thì không tính là rớt mạng.
4. Người gọi nhận `ACCEPTED` mà chưa từng tạo offer thì tạo offer. Đã tạo nhưng hình tiếng chưa nối hoặc đã mất thì lấy lại ice-servers và gửi offer mới với `iceRestart: true`. Hình tiếng vẫn chạy thì không làm gì.

- Quá 30 giây: `DISCONNECTED`. `CALL_RESUME` sau đó nhận `CALL_NOT_FOUND`, client đóng cuộc gọi.
- **Người gọi rớt lúc đang đổ chuông:** chuông vẫn tiếp tục và vẫn tính 45 giây. Mốc nào tới trước thì theo mốc đó: 30 giây là `DISCONNECTED`, 45 giây là `MISSED`. Người nhận bấm nghe trong lúc này vẫn được `ACCEPTED`, hẹn giờ 30 giây của người gọi chạy tiếp. Người gọi nối lại thì nhận `ACCEPTED` và tạo offer. Mốc 20 giây của người nhận vẫn chạy, nên có thể kết thúc `FAILED` trước khi người gọi kịp nối lại.
- Hai bên cùng rớt: mỗi bên một hẹn giờ, mốc nào hết trước thì kết thúc.
- Mạng đứt âm thầm thì server phát hiện trễ theo heartbeat, nên thời gian chờ thực tế dài hơn 30 giây.
- Tải lại trang gọi tạo `deviceId` mới nên **không** nối lại được. Cuộc gọi cũ kết thúc bằng `CALL_END` ở `pagehide`, hoặc `DISCONNECTED` sau 30 giây. Trong lúc đó người này vẫn bận. Trang nên hỏi xác nhận trước khi rời.
- Logout hoặc bị thu hồi phiên: kết thúc ngay, không chờ 30 giây, kể cả khi thiết bị đang trong thời gian chờ nối lại.

**Mở trang hoặc vừa kết nối lại.** SUBSCRIBE, chờ PONG, rồi gọi `GET /api/v1/calls/current`. Cách dùng kết quả:

- Có `CALL_STATE` tới trong lúc chờ API thì bỏ kết quả đó và gọi lại API.
- **Nơi chỉ đang đổ chuông** (app mobile, tab chưa nghe): kết quả là `null`, hoặc `callId` khác, hoặc đã `ACCEPTED`, thì tắt chuông của cuộc gọi cũ. Đây là cách tắt chuông khi đã lỡ `ENDED` lúc mất mạng hoặc khi backend khởi động lại.
- **Nơi đang giữ cuộc gọi**: không tự đóng theo API. Gửi `CALL_RESUME`, nhận `CALL_NOT_FOUND` mới đóng.

### Server kiểm tra mỗi bản tin

Kiểm theo thứ tự, dừng ở lỗi đầu tiên:

1. Phiên đăng nhập, tài khoản và đích SEND, ở `StompAuthChannelInterceptor` như hiện nay. Sai thì trả STOMP `ERROR`.
2. Kích thước, JSON, `type`: tối đa 32 KiB cả bản tin. `CALL_STATE` do client gửi là `UNSUPPORTED_TYPE`. Từ bước này lỗi trả bằng JSON `ERROR`.
3. Với `CALL_INVITE`: phòng tồn tại, là `DIRECT`, có đúng hai thành viên và người gửi là một trong hai. Sai thì `ACCESS_DENIED`, cùng một thông báo cho mọi trường hợp.
4. Với bản tin có `callId`: sai `callId`, cuộc gọi đã hết, người gửi không tham gia, hoặc `conversationId` không khớp đều trả `CALL_NOT_FOUND` **giống hệt nhau**. Ngoại lệ duy nhất là `CALL_END` gửi lại của chính người tham gia.
5. Cả hai còn là thành viên. Không còn thì kết thúc cuộc gọi, người gửi nhận thêm `ACCESS_DENIED`. `ENDED` vẫn gửi cho cả hai người tham gia còn phiên hợp lệ, để client kịp tắt mic, camera.
6. Vai trò, trạng thái, thiết bị. Sai thì `CALL_STATE_CONFLICT`, cuộc gọi giữ nguyên.

`CALL_RESUME` của người tham gia nhưng sai `deviceId` trả `CALL_STATE_CONFLICT`. Không ghi SDP, ICE, `credential` TURN hoặc cả payload vào log, chỉ ghi `callId`, `type`, trạng thái và mã lỗi.

**Ghi chú cho backend, theo code hiện có:**

- `StompAuthChannelInterceptor.handleSend` đang chặn mọi đích ngoài ba đích cũ bằng STOMP `ERROR` `ACCESS_DENIED`. Cần thêm `/app/realtime/calls`. Trước khi có bản backend này, client **không** gửi tới đích mới, vì web và mobile hiện dừng hẳn kết nối khi gặp lỗi đó.
- Nghe `SessionRevokedEvent` để kết thúc cuộc gọi khi logout. Lưu `sid` trong cuộc gọi, vì `WebSocketSessionRegistry` đã xóa `sid` của thiết bị đang rớt mạng. Refresh token giữ nguyên `sid`, nên thường không đổi. Nếu người dùng đăng nhập lại và `CALL_RESUME` đến từ `sid` khác thì nhớ cả hai: `sid` nào từng giữ cuộc gọi bị thu hồi cũng kết thúc cuộc gọi.
- Chưa có sự kiện khi khóa tài khoản hoặc đổi thành viên, nên hai việc này chỉ được phát hiện ở bản tin gọi kế tiếp.
- Sau khi gắn socket vào cuộc gọi phải kiểm lại socket còn mở và phiên còn hiệu lực. Nếu socket vừa đóng thì bắt đầu chờ 30 giây ngay, nếu phiên vừa bị thu hồi thì kết thúc ngay.

### REST và trang gọi

Hai API có trong [OpenAPI](openapi.yaml), đều cần Access JWT: `GET /api/v1/calls/current` và `GET /api/v1/calls/ice-servers`. API lịch sử thuộc W4-BE-10.

| Địa chỉ trang web | Dùng để |
| --- | --- |
| `/call?conversationId=<id>&media=video` | Gọi đi. `media` là `video` hoặc `audio`, đổi sang `VIDEO`, `AUDIO` khi gửi |
| `/call?conversationId=<id>&callId=<uuid>` | Nghe cuộc gọi đến |

- Không để token trong URL. Chưa đăng nhập thì đăng nhập xong quay lại đúng trang. Chỉ nhận đường dẫn quay lại bắt đầu bằng `/call?` trong cùng trang web, để tránh bị chuyển sang trang lạ.
- Thiếu hoặc sai tham số thì báo link không hợp lệ, không gọi.
- Mở link không tự gọi và không tự nghe. Người dùng bấm nút **Gọi** hoặc **Nghe** thì mới mở thiết bị: `AUDIO` chỉ xin mic, `VIDEO` xin cả mic và camera. Mở được rồi mới gửi `CALL_INVITE` hoặc `CALL_ACCEPT`.
- Không mở được thiết bị mà `media` đó cần: người gọi chưa gửi `CALL_INVITE` nên chỉ báo lỗi. Người nhận gửi `CALL_END` kèm `reason: FAILED`.
- Trang nghe gọi `GET /api/v1/calls/current`: đúng `callId`, đang `RINGING` và mình là `calleeId` thì hiện nút Nghe. Khác thì báo cuộc gọi đã kết thúc hoặc đang ở nơi khác.
- **Mobile** chỉ báo chuông, từ chối (`CALL_END` với `deviceId` của app) và mở trang trên bằng trình duyệt qua `https`. App không gửi `CALL_INVITE`, `CALL_ACCEPT`, SDP hay ICE. App tắt chuông khi nhận `ACCEPTED` hoặc `ENDED`, và gọi `GET /api/v1/calls/current` khi quay lại foreground.

### Ví dụ JSON

Phòng `101` là phòng `DIRECT`. A là người gọi, id `42`. B là người nhận, id `43`. SDP đã rút gọn.

A → server, `CALL_INVITE`:

```json
{
  "protocolVersion": "1.0",
  "type": "CALL_INVITE",
  "requestId": "0b8f5c1e-6a3d-4f7e-9c21-5d4e3f2a1b01",
  "conversationId": "101",
  "payload": {"media": "VIDEO", "deviceId": "a1a1a1a1-1111-4111-8111-aaaaaaaaaaaa"}
}
```

Server → A, `CALL_STATE` `RINGING`:

```json
{
  "protocolVersion": "1.0",
  "type": "CALL_STATE",
  "requestId": "0b8f5c1e-6a3d-4f7e-9c21-5d4e3f2a1b01",
  "conversationId": "101",
  "payload": {
    "callId": "c0c0c0c0-2222-4222-8222-cccccccccccc",
    "state": "RINGING",
    "media": "VIDEO",
    "callerId": "42",
    "calleeId": "43",
    "activeDeviceId": "a1a1a1a1-1111-4111-8111-aaaaaaaaaaaa",
    "startedAt": "2027-01-04T08:30:00Z",
    "ringExpiresAt": "2027-01-04T08:30:45Z"
  }
}
```

Server → mọi tab, thiết bị của B, `CALL_STATE` `RINGING`:

```json
{
  "protocolVersion": "1.0",
  "type": "CALL_STATE",
  "requestId": "0b8f5c1e-6a3d-4f7e-9c21-5d4e3f2a1b01",
  "conversationId": "101",
  "payload": {
    "callId": "c0c0c0c0-2222-4222-8222-cccccccccccc",
    "state": "RINGING",
    "media": "VIDEO",
    "callerId": "42",
    "calleeId": "43",
    "activeDeviceId": null,
    "startedAt": "2027-01-04T08:30:00Z",
    "ringExpiresAt": "2027-01-04T08:30:45Z"
  }
}
```

B → server, `CALL_ACCEPT`:

```json
{
  "protocolVersion": "1.0",
  "type": "CALL_ACCEPT",
  "requestId": "0b8f5c1e-6a3d-4f7e-9c21-5d4e3f2a1b02",
  "conversationId": "101",
  "payload": {"callId": "c0c0c0c0-2222-4222-8222-cccccccccccc", "deviceId": "b1b1b1b1-3333-4333-8333-bbbbbbbbbbbb"}
}
```

Server → mọi tab, thiết bị của B, `CALL_STATE` `ACCEPTED`. A nhận bản tương tự với `activeDeviceId` của A:

```json
{
  "protocolVersion": "1.0",
  "type": "CALL_STATE",
  "requestId": "0b8f5c1e-6a3d-4f7e-9c21-5d4e3f2a1b02",
  "conversationId": "101",
  "payload": {
    "callId": "c0c0c0c0-2222-4222-8222-cccccccccccc",
    "state": "ACCEPTED",
    "media": "VIDEO",
    "callerId": "42",
    "calleeId": "43",
    "activeDeviceId": "b1b1b1b1-3333-4333-8333-bbbbbbbbbbbb",
    "startedAt": "2027-01-04T08:30:00Z",
    "acceptedAt": "2027-01-04T08:30:12Z"
  }
}
```

A → server, `CALL_OFFER`:

```json
{
  "protocolVersion": "1.0",
  "type": "CALL_OFFER",
  "requestId": "0b8f5c1e-6a3d-4f7e-9c21-5d4e3f2a1b03",
  "conversationId": "101",
  "payload": {
    "callId": "c0c0c0c0-2222-4222-8222-cccccccccccc",
    "deviceId": "a1a1a1a1-1111-4111-8111-aaaaaaaaaaaa",
    "negotiationId": 1,
    "sdp": "v=0\r\n...(rút gọn)...\r\n"
  }
}
```

Server → thiết bị đang giữ của B, `CALL_OFFER`:

```json
{
  "protocolVersion": "1.0",
  "type": "CALL_OFFER",
  "requestId": "0b8f5c1e-6a3d-4f7e-9c21-5d4e3f2a1b03",
  "conversationId": "101",
  "payload": {
    "callId": "c0c0c0c0-2222-4222-8222-cccccccccccc",
    "negotiationId": 1,
    "sdp": "v=0\r\n...(rút gọn)...\r\n"
  }
}
```

B → server, `CALL_ANSWER`. A nhận bản không có `deviceId`:

```json
{
  "protocolVersion": "1.0",
  "type": "CALL_ANSWER",
  "requestId": "0b8f5c1e-6a3d-4f7e-9c21-5d4e3f2a1b04",
  "conversationId": "101",
  "payload": {
    "callId": "c0c0c0c0-2222-4222-8222-cccccccccccc",
    "deviceId": "b1b1b1b1-3333-4333-8333-bbbbbbbbbbbb",
    "negotiationId": 1,
    "sdp": "v=0\r\n...(rút gọn)...\r\n"
  }
}
```

A → server, `ICE_CANDIDATE`. B nhận bản không có `deviceId`:

```json
{
  "protocolVersion": "1.0",
  "type": "ICE_CANDIDATE",
  "requestId": "0b8f5c1e-6a3d-4f7e-9c21-5d4e3f2a1b05",
  "conversationId": "101",
  "payload": {
    "callId": "c0c0c0c0-2222-4222-8222-cccccccccccc",
    "deviceId": "a1a1a1a1-1111-4111-8111-aaaaaaaaaaaa",
    "negotiationId": 1,
    "candidate": {
      "candidate": "candidate:1 1 udp 2122260223 192.0.2.10 54321 typ host",
      "sdpMid": "0",
      "sdpMLineIndex": 0,
      "usernameFragment": "Ab1c"
    }
  }
}
```

A → server, `ICE_CANDIDATE` báo hết candidate:

```json
{
  "protocolVersion": "1.0",
  "type": "ICE_CANDIDATE",
  "requestId": "0b8f5c1e-6a3d-4f7e-9c21-5d4e3f2a1b06",
  "conversationId": "101",
  "payload": {
    "callId": "c0c0c0c0-2222-4222-8222-cccccccccccc",
    "deviceId": "a1a1a1a1-1111-4111-8111-aaaaaaaaaaaa",
    "negotiationId": 1,
    "candidate": null
  }
}
```

A → server, `CALL_RESUME` sau khi kết nối lại:

```json
{
  "protocolVersion": "1.0",
  "type": "CALL_RESUME",
  "requestId": "0b8f5c1e-6a3d-4f7e-9c21-5d4e3f2a1b07",
  "conversationId": "101",
  "payload": {"callId": "c0c0c0c0-2222-4222-8222-cccccccccccc", "deviceId": "a1a1a1a1-1111-4111-8111-aaaaaaaaaaaa"}
}
```

A → server, `CALL_END`:

```json
{
  "protocolVersion": "1.0",
  "type": "CALL_END",
  "requestId": "0b8f5c1e-6a3d-4f7e-9c21-5d4e3f2a1b08",
  "conversationId": "101",
  "payload": {"callId": "c0c0c0c0-2222-4222-8222-cccccccccccc", "deviceId": "a1a1a1a1-1111-4111-8111-aaaaaaaaaaaa"}
}
```

Khi không nối được hình tiếng hoặc không mở được mic, camera thì thêm `reason`:

```json
{
  "protocolVersion": "1.0",
  "type": "CALL_END",
  "requestId": "0b8f5c1e-6a3d-4f7e-9c21-5d4e3f2a1b09",
  "conversationId": "101",
  "payload": {"callId": "c0c0c0c0-2222-4222-8222-cccccccccccc", "deviceId": "b1b1b1b1-3333-4333-8333-bbbbbbbbbbbb", "reason": "FAILED"}
}
```

Server → mọi tab, thiết bị của A, `CALL_STATE` `ENDED` sau khi A tắt máy:

```json
{
  "protocolVersion": "1.0",
  "type": "CALL_STATE",
  "requestId": "0b8f5c1e-6a3d-4f7e-9c21-5d4e3f2a1b08",
  "conversationId": "101",
  "payload": {
    "callId": "c0c0c0c0-2222-4222-8222-cccccccccccc",
    "state": "ENDED",
    "media": "VIDEO",
    "callerId": "42",
    "calleeId": "43",
    "activeDeviceId": "a1a1a1a1-1111-4111-8111-aaaaaaaaaaaa",
    "startedAt": "2027-01-04T08:30:00Z",
    "acceptedAt": "2027-01-04T08:30:12Z",
    "endedAt": "2027-01-04T08:35:00Z",
    "reason": "HANGUP"
  }
}
```

Server → tab vừa gọi của A, `CALL_STATE` khi B đang bận:

```json
{
  "protocolVersion": "1.0",
  "type": "CALL_STATE",
  "requestId": "0b8f5c1e-6a3d-4f7e-9c21-5d4e3f2a1b10",
  "conversationId": "101",
  "payload": {
    "callId": "d0d0d0d0-4444-4444-8444-dddddddddddd",
    "state": "ENDED",
    "media": "AUDIO",
    "callerId": "42",
    "calleeId": "43",
    "activeDeviceId": "a1a1a1a1-1111-4111-8111-aaaaaaaaaaaa",
    "startedAt": "2027-01-04T08:40:00Z",
    "endedAt": "2027-01-04T08:40:00Z",
    "reason": "BUSY"
  }
}
```

Server → tab vừa gửi, `ERROR`. `conversationId` là `_control` như mọi `ERROR` khác, client dùng `requestId` để biết lỗi của bản tin nào:

```json
{
  "protocolVersion": "1.0",
  "type": "ERROR",
  "requestId": "0b8f5c1e-6a3d-4f7e-9c21-5d4e3f2a1b07",
  "conversationId": "_control",
  "payload": {"code": "CALL_NOT_FOUND", "message": "Cuộc gọi không tồn tại hoặc đã kết thúc.", "retryable": false}
}
```

### Ai dùng phần nào

Bảng chỉ nêu phần cần đọc, nội dung từng mã việc theo bảng phân công của PM.

| Người | Mã việc | Phần cần đọc |
| --- | --- | --- |
| Nam Anh | W4-BE-05, W4-BE-06 | Toàn bộ mục này, nhất là bảng trạng thái, giữ chỗ, nối lại, kiểm tra mỗi bản tin, ghi chú cho backend; hai API `/calls` |
| Đậu Trần Minh Quân | W4-BE-08, W4-BE-10 | Bộ `reason`, các mốc `startedAt`, `acceptedAt`, `endedAt`, giới hạn khi khởi động lại backend; API `ice-servers` |
| Huy | W4-WEB-06, W4-WEB-07 | Bảng bản tin, `activeDeviceId`, SDP và ICE, các trường hợp cần xử lý, trang gọi |
| Vỹ | W4-WEB-04, W4-WEB-05 | `CALL_STATE`, `activeDeviceId`, địa chỉ trang gọi, quay lại sau đăng nhập |
| Mẫn, Nhựt, Duy, Trường | Mobile | `CALL_STATE`, `GET /calls/current`, từ chối bằng `CALL_END`, mở trang gọi |

## Lỗi ứng dụng

| Code | Ý nghĩa | Xử lý |
| --- | --- | --- |
| `INVALID_ENVELOPE`, `UNSUPPORTED_VERSION`, `UNSUPPORTED_TYPE` | JSON/shape sai hoặc version/type chưa được hỗ trợ trên destination. | Dừng retry, kiểm tra client và hợp đồng. |
| `MESSAGE_TOO_LARGE` | Vượt 32 KiB hoặc giới hạn ký tự. | Giảm nội dung. Tầng transport có thể đóng kết nối nếu vượt giới hạn frame. |
| `ACCESS_DENIED` | Hội thoại không tồn tại, đã giải thể hoặc người gửi không còn quyền. | Không tự gửi lại. |
| `MESSAGE_ID_CONFLICT` | UUID đã gắn với bản ghi có sender, hội thoại hoặc nội dung khác. | Dừng tự retry và đối chiếu tin cục bộ. |
| `RATE_LIMITED` | Quá tốc độ cho phép. | Đợi ít nhất `retryAfterSeconds` rồi áp dụng backoff. |
| `TEMPORARY_FAILURE` | Không xác nhận được kết quả lưu hoặc backend tạm lỗi. | Giữ Pending và thử lại với cùng UUID trong giới hạn. |
| `MAINTENANCE` | Giao dịch mới bị chặn trong bảo trì. | Giữ Pending và đọc trạng thái công khai có backoff. Chỉ tiếp tục khi enabled=false. Có thể nhận retryAfterSeconds nếu Backend có ước lượng. |
| `CALL_NOT_FOUND` | Sai `callId`, cuộc gọi đã hết hoặc không phải người tham gia. Trả giống nhau cho mọi trường hợp. | Dừng chuông, đóng cuộc gọi đó. Không gửi lại. |
| `CALL_STATE_CONFLICT` | Bản tin gọi sai vai trò, trạng thái hoặc thiết bị. Cuộc gọi không đổi. | Không gửi lại. Theo `CALL_STATE` mới nhất, chưa có thì gọi `GET /api/v1/calls/current`. |

Nguồn kỹ thuật [STOMP 1.2](https://stomp.github.io/stomp-specification-1.2.html), [Spring STOMP token authentication](https://docs.spring.io/spring-framework/reference/web/websocket/stomp/authentication-token-based.html), [Spring simple broker và giới hạn STOMP receipt](https://docs.spring.io/spring/reference/7.0/web/websocket/stomp/handle-broker-relay.html), [thứ tự nhận frame trong Spring](https://docs.spring.io/spring-framework/reference/web/websocket/stomp/ordered-messages.html).

## Đo reconnect và thử lại

- Ghi T0 lúc làm đứt đường truyền, Td lúc client phát hiện hoặc nhận tín hiệu transport/network, Tr lúc đường mạng trở lại có thể truy cập Backend hoặc endpoint dự phòng đã sẵn sàng được xác nhận tại môi trường thử, Ta lúc client có access phù hợp, Tp lúc nhận PONG tương quan sau CONNECT/SUBSCRIBE. Báo riêng Td−T0, khoảng offline, Ta−max(Td,Tr) và Tp−max(Td,Tr). Mục tiêu readiness vẫn ≤10 giây kể từ max(Td,Tr) đến Tp trên client foreground với endpoint khỏe. Silent drop phải báo cả T0→Tp để thấy độ trễ người dùng. Cách diễn giải điểm đo cần PM xác nhận trước AT; không tuyên bố ≤10 giây từ T0 với ngưỡng silent drop 20 giây.
- Thử foreground với lần reconnect đầu sau khoảng 1 giây, connect/subscription và PONG trong phần ngân sách còn lại. Mốc thử PONG 3 giây sau CONNECTED, giới hạn tổng nỗ lực đầu 9 giây sau khi bắt đầu. Những nỗ lực sau theo backoff có jitter từ 1–30 giây và tối đa 5 lần một đợt. Thời gian refresh nằm trong phép đo; điều chỉnh ngân sách bằng kết quả đo, không bỏ Retry-After để đạt số. Browser sleep hoặc mobile background không được dùng làm phép đo foreground.
- Đợt mới khi mạng chuyển sang thật sự khả dụng, quay lại foreground sau gián đoạn đủ điều kiện, trạng thái maintenance chuyển sang mở sau khi polling hoặc Retry thủ công. Gom tín hiệu để tránh nhiều vòng chạy cùng lúc. Dừng retry khi bị thu hồi hoặc lỗi quyền cố định. Heartbeat STOMP transport và PING/PONG readiness là hai mục đích riêng.
- Khi mất ACK sau commit, retry cùng messageId và payload nhưng requestId mới. Backend xử lý trên cùng khóa bền vững giữa primary/secondary. Client sau reload hoặc process death phục hồi hàng đợi theo tài khoản và hội thoại nếu còn được phép lưu. Giữ nháp khi lỗi tạm thời. Khi logout/thu hồi, xóa dữ liệu theo chính sách SRS. Khi mất quyền từng tài nguyên, dừng gửi và tránh hiển thị cache cho tài khoản khác.

## Tương thích và bù tin sau tuần 2

- Tuần 2 dùng week2Inbound và week2Outbound. Inbound chặt, root giữ shape 1.0, payload server cho phép field additive. Client v0.4 bỏ qua field payload lạ nhưng vẫn kiểm các field bắt buộc, type, enum và scope. Client cũ strict chỉ nhận format cũ. Không phát field/profile mới cho client legacy. Riêng các type thêm sau tuần 2 (`RECEIPT_UPDATE`, `FRIENDSHIP_UPDATE`, bản tin gọi) phát trên cùng queue mà không cần khai báo profile, client phải bỏ qua type mình không biết.
- Profile cursor dùng định danh khả năng `cursor-v1` khai báo ở STOMP CONNECT bằng header `x-uth-profile`, server xác nhận profile đã chọn trong CONNECTED. Không có header hoặc giá trị không hỗ trợ thì dùng week2 baseline. Chỉ khi profile đã được cả hai phía xác nhận mới gửi MESSAGE và ACK_SERVER có seq bắt buộc. Thêm field tương thích không đổi protocolVersion. Breaking change cần profile/version được duyệt riêng.
- requestId là mã tương quan của lần SEND và ACK/PONG/ERROR ở session yêu cầu. Fanout legacy giữ ví dụ hiện tại. Fanout cursor dùng requestId do Backend tạo cho event, client dedup bằng messageId. Timestamp luôn UTC Z, dùng seq để sắp thứ tự trong hội thoại. seq string, không chuyển sang number. Kiểm text theo Unicode code point và toàn bộ JSON đã serialize theo byte UTF-8 trước parse, gồm cả ký tự escape và envelope.
- Cấp sequence tăng trong giao dịch lưu theo hội thoại. Hỗ trợ GET lịch sử và GET sync trong OpenAPI. Trang dùng keyset/snapshot, nhất quán với quyền hiện hành. Client tải snapshot nếu cursor không còn dùng được, nhận live event vào buffer trong lúc bù, merge/dedup rồi mới lưu checkpoint, ưu tiên seq khi hiển thị. Khoảng trống số học có thể đến từ phạm vi quyền hoặc dữ liệu đã được xử lý ở server. Không đánh dấu thiếu chỉ vì seq không liên tiếp.
- Receipt/quy tắc unread nằm trong module profile. ACK_SERVER chỉ xác nhận commit, ACK_PERSISTED chỉ xác nhận lưu bền tại peer. Không suy ra DELIVERED/READ từ việc nhận frame hoặc đã gửi qua P2P.

Xem [profile module](MODULE_PROFILES.md) và [bảng xử lý lỗi](README.md) để đồng bộ giữa REST, STOMP và ba nền tảng.

### Điều kiện nghiệm thu mục tiêu reconnect — chờ duyệt trong PR

- Ghi mốc bằng đồng hồ đơn điệu trên harness nếu có thể: **T0** lỗi được đưa vào, **Td** client phát hiện, **Tr** mạng hoặc endpoint dự phòng sẵn sàng theo probe độc lập với client, **Ta** xác thực có thể dùng, **Tp** CONNECTED + SUBSCRIBE + PONG tương quan. Mỗi ca công bố cả **Tp−T0** mà người dùng trải qua, **Td−T0**, **Tp−max(Td,Tr)** và thời gian refresh/ready, không lấy riêng CONNECTED thay PONG.
- Đề xuất giữ tiêu chí readiness **≤10 giây từ max(Td,Tr) đến Tp** cho foreground khi đường mạng phục hồi và endpoint thực sự sẵn sàng. Cách đo cuối cùng chờ PM và các Lead xác nhận; nếu SRS được diễn giải ≤10 giây từ T0 thì cấu hình heartbeat phát hiện silent drop 20 giây chưa đáp ứng. Ghi rõ thất bại và thử cấu hình mới để đạt cam kết, không tự đổi mốc nghiệm thu.
- Cold background rồi foreground, silent drop foreground, đổi Wi-Fi/4G, hết access khi socket đứt và tắt primary có kịch bản đo riêng. Không gộp thời gian offline do mạng hoặc thời gian bị rate limit vào số liệu ready mà không giải thích. Nếu chưa chạy, ghi NOT TESTED. Xem V04-09, V04-24.
