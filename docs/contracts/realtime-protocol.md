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
| SEND | Tin văn bản gửi đến `/app/realtime/messages`, PING đến `/app/realtime/ping`, đánh dấu đã đọc (`RECEIPT_UPDATE`) đến `/app/realtime/receipts`. Dùng `content-type:application/json`. Client chỉ SEND các đích này. Backend kiểm tra ánh xạ destination/type. |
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
- Reconnect dùng backoff có jitter. Mốc SRS là 1–30 giây, tối đa 5 lần mỗi đợt. Lấy JWT còn hiệu lực, CONNECT lại và SUBSCRIBE lại và đợi PONG trước khi gửi tin. Nếu hết access JWT, dùng coordinator single-flight của REST. Khi refresh bị xác nhận không còn hợp lệ và không có credential mới, yêu cầu đăng nhập lại. Timeout, mất mạng, 429, 503 hoặc 5xx giữ phiên.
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

Backend xác thực quyền trước kiểm tra trùng và kiểm tra membership còn hiệu lực trong đường ghi để tránh gửi song song với thao tác loại thành viên. Kiểm tra `client_msg_id` có unique ở DB. Nếu cùng UUID, sender, hội thoại và nội dung nguyên văn, chỉ có một dòng tin nhắn, client nhận ACK từ kết quả đã lưu. Nếu bất kỳ thành phần nào khác, trả `MESSAGE_ID_CONFLICT` hoặc lỗi quyền tương ứng và không tiết lộ bản ghi cũ. Hai request song song dùng cùng quy tắc. Thành viên nhận gộp sự kiện trùng theo `messageId`. Một commit DB có thể thành công dù fanout thất bại. Chống mất sự kiện giữa commit và publish cần transactional outbox hoặc cơ chế phục hồi tương đương, nằm trong backlog. ACK vẫn chỉ phản ánh kết quả lưu.

### Trạng thái và xác nhận

| Mốc | Điều kiện cho phép đổi trạng thái |
| --- | --- |
| Server nhận frame | Kết nối/transport xử lý frame. Việc SEND thành công không đổi trạng thái `LOCAL_PENDING`. |
| `SENT_SERVER` | Client nhận JSON `ACK_SERVER` khớp `messageId` sau commit. `storedAt` dùng timestamp lưu lần đầu, không khẳng định thời điểm commit chính xác đến mili giây. |
| `SENT_P2P` | Peer báo `ACK_PERSISTED` sau lưu bền vững. Vẫn cần đồng bộ lên Backend ở mốc P2P. |
| `DELIVERED` | Chỉ khi có receipt người nhận hợp lệ theo `RECEIPT_UPDATE` sau này. Server phát sự kiện hoặc STOMP giao frame không tự sinh receipt người dùng. |
| `READ` | Chỉ khi có receipt đọc của người nhận. Với nhóm, receipt từng thành viên; quy tắc tổng hợp UI chờ duyệt. Không suy ra từ ACK hoặc timestamp. |

`RECEIPT_UPDATE` giữ trong Envelope gốc. Tuần 2 chưa mở destination receipt hoặc ghi DB receipt. Các ví dụ receipt phía dưới chỉ minh họa sự khác biệt giữa đã nhận và đã đọc. Cursor và resume dùng profile sau tuần 2. Signaling, attachment và quản lý hội thoại triển khai theo mốc trong MODULE_PROFILES.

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

Nguồn kỹ thuật [STOMP 1.2](https://stomp.github.io/stomp-specification-1.2.html), [Spring STOMP token authentication](https://docs.spring.io/spring-framework/reference/web/websocket/stomp/authentication-token-based.html), [Spring simple broker và giới hạn STOMP receipt](https://docs.spring.io/spring/reference/7.0/web/websocket/stomp/handle-broker-relay.html), [thứ tự nhận frame trong Spring](https://docs.spring.io/spring-framework/reference/web/websocket/stomp/ordered-messages.html).

## Đo reconnect và thử lại

- Ghi T0 lúc làm đứt đường truyền, Td lúc client phát hiện hoặc nhận tín hiệu transport/network, Tr lúc đường mạng trở lại có thể truy cập Backend hoặc endpoint dự phòng đã sẵn sàng được xác nhận tại môi trường thử, Ta lúc client có access phù hợp, Tp lúc nhận PONG tương quan sau CONNECT/SUBSCRIBE. Báo riêng Td−T0, khoảng offline, Ta−max(Td,Tr) và Tp−max(Td,Tr). Mục tiêu readiness vẫn ≤10 giây kể từ max(Td,Tr) đến Tp trên client foreground với endpoint khỏe. Silent drop phải báo cả T0→Tp để thấy độ trễ người dùng. Cách diễn giải điểm đo cần PM xác nhận trước AT; không tuyên bố ≤10 giây từ T0 với ngưỡng silent drop 20 giây.
- Thử foreground với lần reconnect đầu sau khoảng 1 giây, connect/subscription và PONG trong phần ngân sách còn lại. Mốc thử PONG 3 giây sau CONNECTED, giới hạn tổng nỗ lực đầu 9 giây sau khi bắt đầu. Những nỗ lực sau theo backoff có jitter từ 1–30 giây và tối đa 5 lần một đợt. Thời gian refresh nằm trong phép đo; điều chỉnh ngân sách bằng kết quả đo, không bỏ Retry-After để đạt số. Browser sleep hoặc mobile background không được dùng làm phép đo foreground.
- Đợt mới khi mạng chuyển sang thật sự khả dụng, quay lại foreground sau gián đoạn đủ điều kiện, trạng thái maintenance chuyển sang mở sau khi polling hoặc Retry thủ công. Gom tín hiệu để tránh nhiều vòng chạy cùng lúc. Dừng retry khi bị thu hồi hoặc lỗi quyền cố định. Heartbeat STOMP transport và PING/PONG readiness là hai mục đích riêng.
- Khi mất ACK sau commit, retry cùng messageId và payload nhưng requestId mới. Backend xử lý trên cùng khóa bền vững giữa primary/secondary. Client sau reload hoặc process death phục hồi hàng đợi theo tài khoản và hội thoại nếu còn được phép lưu. Giữ nháp khi lỗi tạm thời. Khi logout/thu hồi, xóa dữ liệu theo chính sách SRS. Khi mất quyền từng tài nguyên, dừng gửi và tránh hiển thị cache cho tài khoản khác.

## Tương thích và bù tin sau tuần 2

- Tuần 2 dùng week2Inbound và week2Outbound. Inbound chặt, root giữ shape 1.0, payload server cho phép field additive. Client v0.4 bỏ qua field payload lạ nhưng vẫn kiểm các field bắt buộc, type, enum và scope. Client cũ strict chỉ nhận format cũ. Không phát field/profile mới cho client legacy.
- Profile cursor dùng định danh khả năng `cursor-v1` khai báo ở STOMP CONNECT bằng header `x-uth-profile`, server xác nhận profile đã chọn trong CONNECTED. Không có header hoặc giá trị không hỗ trợ thì dùng week2 baseline. Chỉ khi profile đã được cả hai phía xác nhận mới gửi MESSAGE và ACK_SERVER có seq bắt buộc. Thêm field tương thích không đổi protocolVersion. Breaking change cần profile/version được duyệt riêng.
- requestId là mã tương quan của lần SEND và ACK/PONG/ERROR ở session yêu cầu. Fanout legacy giữ ví dụ hiện tại. Fanout cursor dùng requestId do Backend tạo cho event, client dedup bằng messageId. Timestamp luôn UTC Z, dùng seq để sắp thứ tự trong hội thoại. seq string, không chuyển sang number. Kiểm text theo Unicode code point và toàn bộ JSON đã serialize theo byte UTF-8 trước parse, gồm cả ký tự escape và envelope.
- Cấp sequence tăng trong giao dịch lưu theo hội thoại. Hỗ trợ GET lịch sử và GET sync trong OpenAPI. Trang dùng keyset/snapshot, nhất quán với quyền hiện hành. Client tải snapshot nếu cursor không còn dùng được, nhận live event vào buffer trong lúc bù, merge/dedup rồi mới lưu checkpoint, ưu tiên seq khi hiển thị. Khoảng trống số học có thể đến từ phạm vi quyền hoặc dữ liệu đã được xử lý ở server. Không đánh dấu thiếu chỉ vì seq không liên tiếp.
- Receipt/quy tắc unread nằm trong module profile. ACK_SERVER chỉ xác nhận commit, ACK_PERSISTED chỉ xác nhận lưu bền tại peer. Không suy ra DELIVERED/READ từ việc nhận frame hoặc đã gửi qua P2P.

Xem [profile module](MODULE_PROFILES.md) và [bảng xử lý lỗi](README.md) để đồng bộ giữa REST, STOMP và ba nền tảng.

### Điều kiện nghiệm thu mục tiêu reconnect — chờ duyệt trong PR

- Ghi mốc bằng đồng hồ đơn điệu trên harness nếu có thể: **T0** lỗi được đưa vào, **Td** client phát hiện, **Tr** mạng hoặc endpoint dự phòng sẵn sàng theo probe độc lập với client, **Ta** xác thực có thể dùng, **Tp** CONNECTED + SUBSCRIBE + PONG tương quan. Mỗi ca công bố cả **Tp−T0** mà người dùng trải qua, **Td−T0**, **Tp−max(Td,Tr)** và thời gian refresh/ready, không lấy riêng CONNECTED thay PONG.
- Đề xuất giữ tiêu chí readiness **≤10 giây từ max(Td,Tr) đến Tp** cho foreground khi đường mạng phục hồi và endpoint thực sự sẵn sàng. Cách đo cuối cùng chờ PM và các Lead xác nhận; nếu SRS được diễn giải ≤10 giây từ T0 thì cấu hình heartbeat phát hiện silent drop 20 giây chưa đáp ứng. Ghi rõ thất bại và thử cấu hình mới để đạt cam kết, không tự đổi mốc nghiệm thu.
- Cold background rồi foreground, silent drop foreground, đổi Wi-Fi/4G, hết access khi socket đứt và tắt primary có kịch bản đo riêng. Không gộp thời gian offline do mạng hoặc thời gian bị rate limit vào số liệu ready mà không giải thích. Nếu chưa chạy, ghi NOT TESTED. Xem V04-09, V04-24.
