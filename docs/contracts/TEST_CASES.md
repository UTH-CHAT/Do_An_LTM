# Kịch bản kiểm thử API Contract v0.4

**DRAFT / PROPOSED · Tất cả ca runtime dưới đây là NOT TESTED.**

Đối chiếu [OpenAPI](openapi.yaml), [Realtime](realtime-protocol.md) và [Envelope](asyncapi-envelope.schema.json). Test UI bằng dữ liệu mock và kiểm tra tĩnh tài liệu không thay thế chạy với Backend thật.

## Điều kiện và dữ liệu thử chung

- Dùng môi trường HTTPS/WSS thử nghiệm với dữ liệu giả, username/password lấy từ fixture riêng của Backend. Ký hiệu A, B, C là tài khoản sinh viên đang hoạt động, D là tài khoản quản trị không tham gia hội thoại. A và B thuộc hội thoại `101` (1-1), A/B/C thuộc hội thoại nhóm `103`. C/D không thuộc `101`. Chuẩn bị thêm tài khoản bị khóa và tài khoản có cờ bắt đổi mật khẩu.
- Dùng UUID như trong ví dụ realtime cho lần thử đầu, tạo fixture riêng khi mỗi test cần trạng thái ban đầu. Quan sát DB bằng tài khoản test được phép hoặc test fixture, không ghi credential, cookie, hash hoặc nội dung cá nhân vào bằng chứng.
- Với Web, gọi đúng origin đã cấu hình và dùng cookie jar riêng. Với Android/iOS, dùng kênh mobile, hai thiết bị hoặc emulator/simulator và bộ phiên độc lập. Trình giả lập STOMP chỉ thay thế client kiểm thử protocol, chưa được tính là thiết bị iOS/Android.
- M là điều kiện ưu tiên của bản nháp. M (backlog) là yêu cầu mức M của dự án nhưng thuộc mốc sau tuần 2. Trạng thái `PASSED` chỉ ghi kèm môi trường, commit/build, ngày và bằng chứng khi chạy đạt.

## REST

| ID | Điều kiện | Dữ liệu | Bước thực hiện | Kết quả mong đợi | Ưu tiên | Trạng thái |
| --- | --- | --- | --- | --- | --- | --- |
| AUTH-01 | Web, A hợp lệ | identifier có khoảng trắng ngoài, password đúng, rememberMe=false | Gọi login, sau đó gọi me bằng JWT nhận được | 200 login và me. Identifier chuẩn, role do server cấp, cookie Secure/HttpOnly/SameSite/Lax đúng Path và không Domain, không Max-Age. JSON Web không chứa refreshToken. | M | NOT TESTED |
| AUTH-02 | Native, B hợp lệ | rememberMe=true, X-Auth-Client: mobile | Login trên Android và iOS | 200, access JWT và refresh opaque trong JSON. Không Set-Cookie. Client lưu refresh trong SecureStore, giới hạn theo thời hạn phiên. | M | NOT TESTED |
| AUTH-03 | Cả hai kênh | Sai password, identifier không tồn tại, tài khoản khóa | Login riêng từng fixture | 401 và INVALID_CREDENTIALS cùng hình dạng, không tiết lộ tài khoản tồn tại hoặc trả credential. | M | NOT TESTED |
| AUTH-04 | Login request chưa gửi | Thiếu rememberMe, kiểu string thay boolean, identifier trắng, có thêm role | Gọi login với từng body | 400 INVALID_REQUEST, không tạo phiên hoặc thay đổi quyền. | M | NOT TESTED |
| AUTH-05 | Fixture có password hợp lệ chứa khoảng trắng | Password gốc và password bị trim | Gọi hai request login | Giữ nguyên password, chỉ input đúng đăng nhập được. | M | NOT TESTED |
| AUTH-06 | Hai phiên hợp lệ | JWT A và JWT B | Gọi me bằng JWT A | Chỉ trả ID/identifier/tên/role của A. Có X-Request-Id và no-store; không có hash, email hoặc dữ liệu B. | M | NOT TESTED |
| AUTH-07 | Request me | Thiếu JWT, JWT sai hoặc hết hạn, refresh ở vị trí access JWT | Gọi me với từng biến thể | 401 AUTH_TOKEN_INVALID, không trả hồ sơ. | M | NOT TESTED |
| AUTH-08 | Phiên Web và Mobile hoạt động | Cookie Web hoặc Bearer refresh Mobile | Refresh từng kênh, gọi me bằng access mới, thử lại refresh cũ | 200 và me thành công. Cookie/JSON đúng kênh. Refresh cũ trả 401 REFRESH_TOKEN_INVALID, hạn tuyệt đối của phiên giữ nguyên. | M | NOT TESTED |
| AUTH-09 | Hai request cùng refresh, dùng fixture cô lập | T0 là refresh hiện hành | Gửi hai refresh cùng lúc | Một lần 200 và một lần 401, một credential hiện hành. Backend không tạo thêm phiên. | M | NOT TESTED |
| AUTH-10 | A có hai phiên độc lập | Refresh và access phiên 1, access phiên 2 | Logout phiên 1, lặp lại logout, gọi me và refresh ở hai phiên | Logout trả 204 không body cả hai lần, Web xóa cookie. Phiên 1 mất hiệu lực, phiên 2 còn truy cập được. | M | NOT TESTED |
| AUTH-11 | Chạy qua browser khác origin/cấu hình sai | Origin ngoài allowlist; hoặc kênh mobile kèm Origin; hoặc trộn cookie Web với credential Mobile | Thử login, refresh và logout | Từ chối kênh trộn bằng 400 INVALID_REQUEST, hoặc Origin bằng 403 ORIGIN_NOT_ALLOWED. Không đổi trạng thái phiên. Kiểm trong từng trường hợp riêng. | M | NOT TESTED |
| AUTH-12 | Cấu hình rate limit test đã thống nhất | Login sai vượt ngưỡng | Gọi lặp đến khi đạt ngưỡng | 429 RATE_LIMITED với Retry-After dương, không lộ mật khẩu/tài khoản trong log. | M | NOT TESTED |
| AUTH-13 | Fixture cần đổi mật khẩu | Password đúng, must_change_password=true | Gọi login | 403 PASSWORD_CHANGE_REQUIRED, cấp Password Change Token giới hạn sau xác thực thành công, không cấp phiên access/refresh. | M | NOT TESTED |
| AUTH-14 | Backend bật bảo trì | Cookie/refresh còn hiệu lực | Gọi login, me, refresh, logout | Kênh standard nhận 503 MAINTENANCE khi credential hợp lệ và maintenance bật. Logout đủ credential vẫn thu hồi. Quyền SYSTEM_ADMIN Web maintenance kiểm riêng ở V04-01. | M | NOT TESTED |
| AUTH-15 | Login gửi sai nội dung | Content-Type text/plain, không gửi JSON | Gọi login | 415 UNSUPPORTED_MEDIA_TYPE, không tạo phiên. | M | NOT TESTED |

## STOMP và dữ liệu realtime

| ID | Điều kiện | Dữ liệu | Bước thực hiện | Kết quả mong đợi | Ưu tiên | Trạng thái |
| --- | --- | --- | --- | --- | --- | --- |
| RT-01 | A có JWT hợp lệ | CONNECT/STOMP 1.2, heartbeat 10000,10000 | Mở WSS, CONNECT, SUBSCRIBE queue riêng rồi gửi PING | CONNECTED sau xác thực và negotiation. Chỉ gửi MESSAGE khi nhận PONG khớp trên queue. PONG cũng không đổi trạng thái tin nhắn. | M | NOT TESTED |
| RT-02 | Socket chưa xác thực | JWT thiếu, sai hoặc hết hạn | Gửi CONNECT với từng biến thể | STOMP ERROR và đóng socket nếu còn transport, không CONNECTED hoặc nhận event. | M | NOT TESTED |
| RT-03 | A và B đã subscribe `101` thông qua queue riêng | MESSAGE hợp lệ, text tiếng Việt và emoji, UUID mới | A gửi, quan sát commit và event riêng của mỗi bên | Một dòng commit. B nhận MESSAGE với senderId từ Principal; A nhận ACK_SERVER sau commit với đúng messageId/requestId. | M | NOT TESTED |
| RT-04 | Mô phỏng transaction rollback ở môi trường thử | MESSAGE hợp lệ, UUID mới | Gửi khi DB rollback | Không có ACK_SERVER, không có broadcast tin chưa commit. ERROR TEMPORARY_FAILURE nếu còn kết nối, tin vẫn Pending. | M | NOT TESTED |
| RT-05 | RT-03 đã commit | Cùng UUID, sender, hội thoại, text; đổi requestId | Gửi lại, gồm trường hợp gửi đồng thời hai request | Một bản ghi. ACK phản ánh timestamp lưu gốc và requestId từng lần thử. Client nhận gộp tin trùng theo UUID. | M | NOT TESTED |
| RT-06 | A đã gửi UUID X vào `101` | UUID X và text khác | A gửi lại | ERROR MESSAGE_ID_CONFLICT, retryable=false, không thêm/sửa bản ghi cũ. | M | NOT TESTED |
| RT-07 | C hoặc D chưa vào hội thoại `101` | JWT C hoặc JWT D, MESSAGE gửi vào `101` | SUBSCRIBE queue cá nhân rồi SEND | ERROR ACCESS_DENIED, không ghi DB, không ACK_SERVER. D không xem được dữ liệu chỉ vì là admin. | M | NOT TESTED |
| RT-08 | A và B đang subscribe | B bị loại khỏi hội thoại hoặc phiên B bị thu hồi | A gửi sau thời điểm đổi quyền, B thử SEND | B không nhận event mới. Nếu chỉ mất membership, gửi vào `101` bị từ chối; nếu phiên bị thu hồi, socket đóng hoặc từ chối giao dịch mới và không còn phát event. | M | NOT TESTED |
| RT-09 | A có phiên hợp lệ | Payload chứa senderId, UUID sai hoặc thiếu, type lỗi, version không hỗ trợ | Gửi từng mẫu trên destination tin nhắn | ERROR INVALID_ENVELOPE/UNSUPPORTED_TYPE/UNSUPPORTED_VERSION tương ứng, không ghi DB. requestId hợp lệ được phản hồi lại. | M | NOT TESTED |
| RT-10 | A đã subscribe | PING hợp lệ | SEND vào `/app/realtime/ping` | PONG trên queue của A, cùng requestId, không messageId, không ghi DB. | M | NOT TESTED |
| RT-11 | Phiên ổn định rồi ngắt mạng | Tin Pending có UUID P | Ngắt sau SEND trước ACK, kết nối lại và subscribe trước khi retry | Backoff phù hợp; mọi lần thử dùng P, chỉ một bản ghi nếu tin lưu thành công. Không tự báo Read hoặc Delivered. | M | NOT TESTED |
| RT-12 | A có JWT hợp lệ | Body quá 32 KiB hoặc text 4.001 code point nhưng còn dưới 32 KiB | Gửi hai trường hợp | MESSAGE_TOO_LARGE hoặc đóng transport với body quá giới hạn frame. Không commit và không ACK. | M | NOT TESTED |
| RT-13 | A đã subscribe | ACK_PERSISTED, RECEIPT_UPDATE | SEND từng type qua STOMP destination tuần 2 | ERROR UNSUPPORTED_TYPE, không giả lập peer ACK hoặc receipt. | M | NOT TESTED |
| RT-14 | A có kết nối đã xác thực | Subscription tới đích tùy ý hoặc SEND thẳng broker/queue | Gửi frame ngoài allowlist | Từ chối frame, có thể STOMP ERROR và đóng kết nối. Không nhận dữ liệu của người dùng khác. | M | NOT TESTED |
| RT-15 | A và B trong `101` | B chưa thao tác nhận/đọc rõ ràng | A gửi và lần lượt theo dõi SEND, ACK_SERVER và fanout | Pending đến khi ACK_SERVER. Không tự tạo Delivered hoặc Read kể cả khi B nhận được frame STOMP. | M | NOT TESTED |
| RT-16 | Kết nối A sẵn sàng | DISCONNECT | Gửi DISCONNECT rồi đóng socket | Backend dọn subscription, client đóng transport có kiểm soát, không tự reconnect nếu người dùng chủ động ngắt. | M | NOT TESTED |
| RT-17 | Backend đã bật maintenance hoặc áp ngưỡng rate limit thử | Hai lần thử gửi hợp lệ ở hai điều kiện | Gửi khi bảo trì và khi vượt rate limit | MAINTENANCE giữ Pending hoặc RATE_LIMITED có retryAfterSeconds. Không ghi mới trong hai lần từ chối. | M | NOT TESTED |
| RT-18 | Backend dừng, phiên P2P đã thiết lập trước đó | MESSAGE text giữa A và B | B lưu bền vững rồi trả ACK_PERSISTED, sau đó đồng bộ lên Backend | A hiển thị SENT_P2P, chưa SENT_SERVER cho tới xác nhận Backend. Sync một bản ghi theo UUID. | M (backlog) | NOT TESTED |
| RT-19 | Receipt contract đã được phê duyệt và triển khai | Receipt của B và receipt giả từ C | B nhận rồi đọc, C thử cập nhật receipt hội thoại `101` | Trạng thái hợp lệ tiến DELIVERED → READ cho B. Receipt C bị từ chối, ACK không thay receipt. | M (backlog) | NOT TESTED |

## Liên nền tảng

| ID | Điều kiện | Dữ liệu | Bước thực hiện | Kết quả mong đợi | Ưu tiên | Trạng thái |
| --- | --- | --- | --- | --- | --- | --- |
| XP-01 | Web, Android và iOS cùng API test | Ba fixture và một input sai trên mỗi client | Login đúng/sai, me, refresh, logout trên từng client | Cùng status/code và hồ sơ công khai; khác kênh refresh theo draft. Mỗi client xóa dữ liệu cục bộ khi logout. | M | NOT TESTED |
| XP-02 | A/B/C thuộc hội thoại nhóm `103` | Mỗi vòng một UUID mới, tin Việt có dấu và emoji | Lần lượt gửi từ Web, Android và iOS, hai client còn lại nhận | Unicode nguyên vẹn, cùng messageId/senderId/sentAt; người gửi chỉ Sent khi có ACK_SERVER, không trùng nếu retry. | M | NOT TESTED |
| XP-03 | Mobile đã login, Web đang mở | Đưa app Mobile xuống nền, khóa tài khoản hoặc thu hồi phiên trong lúc đó | Mở lại app, thử refresh/kết nối lại và gửi tin | Phiên đã thu hồi không truy cập lại, không còn dữ liệu mới. Thông báo hết phiên và quay lại đăng nhập. | M | NOT TESTED |

## Đăng nhập và khôi phục mật khẩu

| ID | Điều kiện | Dữ liệu | Bước thực hiện | Kết quả mong đợi | Ưu tiên | Trạng thái |
| --- | --- | --- | --- | --- | --- | --- |
| REC-01 | Sinh viên A hoạt động | MSSV dạng chuỗi, có số 0 đầu | Login bằng MSSV đầy đủ, thử lại sau khi bỏ số 0 | MSSV nguyên văn đăng nhập được, biến thể khác không ánh xạ nhầm. | M | NOT TESTED |
| REC-02 | Có email trường liên kết | Email của A và password đúng | Gửi email thay MSSV tại login | Từ chối dữ liệu đăng nhập, không cấp JWT. | M | NOT TESTED |
| REC-03 | Admin có tài khoản | Username Admin, password đúng | Login bằng username | Đăng nhập và nhận role từ Backend. | M | NOT TESTED |
| REC-04 | Email của A được phép gửi | a-fixture@ut.edu.vn | Gửi forgot-password và kiểm mail sink | 202 chung; email đã liên kết nhận OTP, response không trả mã. | M (sau tuần 2) | NOT TESTED |
| REC-05 | Có mailbox test | Email sai cú pháp hoặc sai domain | Gọi forgot-password từng biến thể | 400 INVALID_REQUEST, không gửi OTP. | M (sau tuần 2) | NOT TESTED |
| REC-06 | Có A, email không tồn tại, Admin, tài khoản khóa | Bốn email đúng domain | So status, response, headers công khai và phân bố thời gian phản hồi | Cùng 202 và nội dung; chỉ tài khoản người dùng thường đủ điều kiện với email đã xác minh nhận thư. Không tạo tài khoản, ID tương quan mỗi request là độc lập. | M (sau tuần 2) | NOT TESTED |
| REC-07 | Đã cấp OTP | Chuỗi sáu chữ số có 0 đầu | Verify OTP hợp lệ | 200 Reset Token và expiresIn=300, OTP bị tiêu thụ. | M (sau tuần 2) | NOT TESTED |
| REC-08 | OTP chưa hết hạn | Sáu chữ số sai hoặc email không đủ điều kiện | Gọi verify OTP | 400 RECOVERY_OTP_INVALID chung, không cấp token. | M (sau tuần 2) | NOT TESTED |
| REC-09 | OTP đã phát hành | OTP sau 300 giây | Verify đúng mã cũ | 400 RECOVERY_OTP_INVALID. | M (sau tuần 2) | NOT TESTED |
| REC-10 | OTP đã cấp | Cùng một mã và email | Verify hai lần tuần tự và hai request đồng thời trên fixture riêng | Chỉ một lần thành công cho mỗi fixture. | M (sau tuần 2) | NOT TESTED |
| REC-11 | OTP A còn hiệu lực | Yêu cầu gửi lại ở 59 giây và từ 60 giây nếu còn quota | Thử verify mã trước/sau resend thực sự | Lúc cooldown không gửi mới; khi cấp mã mới, mã cũ mất hiệu lực. | M (sau tuần 2) | NOT TESTED |
| REC-12 | Đã nhập sai bốn lần | Resend hợp lệ rồi nhập sai lần thứ năm | Thử verify đúng mã hiện hành sau khi cạn budget | Bị từ chối; resend không xóa số lần sai tích lũy. | M (sau tuần 2) | NOT TESTED |
| REC-13 | Quota tài khoản và IP đã cấu hình | Yêu cầu vượt quota theo từng loại | Gọi forgot-password với fixture có/không có tài khoản | Quota tài khoản trả 202 và ngừng gửi; quota IP công khai trả 429 không phụ thuộc tài khoản. | M (sau tuần 2) | NOT TESTED |
| REC-14 | Cấp Reset Token | Token sau 300 giây | Gọi reset với mật khẩu mới hợp lệ | 401 RESET_TOKEN_INVALID, mật khẩu giữ nguyên. | M (sau tuần 2) | NOT TESTED |
| REC-15 | Có Reset Token còn hạn | Hai request reset song song dùng cùng token | Gửi đồng thời, sau đó gửi lại | Chỉ một request 204, các request sau trả 401. | M (sau tuần 2) | NOT TESTED |
| REC-16 | Có Reset Token, refresh và access JWT | Dùng reset cho me, refresh hoặc STOMP; dùng refresh/access để reset | Thử hoán đổi từng loại | Các credential sai mục đích đều bị từ chối. | M (sau tuần 2) | NOT TESTED |
| REC-17 | Có Reset Token còn hạn | Hai mật khẩu mới khác nhau hoặc vi phạm chính sách | Gửi reset rồi gửi lại với dữ liệu hợp lệ | 422 cho dữ liệu sai. Token chưa bị tiêu thụ và vẫn dùng được nếu còn hạn. | M (sau tuần 2) | NOT TESTED |
| REC-18 | A có hai phiên đang hoạt động | Reset Token hợp lệ và mật khẩu mới | Reset, thử me/refresh trên cả hai phiên và xác minh OTP/token còn lại | 204, mọi phiên và credential recovery cũ mất hiệu lực, thông báo được gửi qua mailbox test. | M (sau tuần 2) | NOT TESTED |
| REC-19 | A còn hai socket STOMP | Đặt lại mật khẩu trong phiên khác | Quan sát socket, thử SEND và fanout sau commit | Socket cũ bị đóng, không giao dịch hoặc nhận dữ liệu mới. | M (sau tuần 2) | NOT TESTED |
| REC-20 | Reset thành công | Cùng MSSV, lần lượt dùng mật khẩu cũ và mới | Login cả hai lần | Cũ bị từ chối. Mới đăng nhập được với phiên mới. Reset không tự đăng nhập. | M (sau tuần 2) | NOT TESTED |
| REC-21 | A đang đăng nhập | Mật khẩu hiện tại sai rồi đúng, mật khẩu mới hợp lệ | Gọi change-password hai lần | 403 với mật khẩu hiện tại sai. 204 khi đúng và toàn bộ phiên, kể cả phiên gọi, bị thu hồi. | M (sau tuần 2) | NOT TESTED |
| REC-22 | Chưa bật dịch vụ mail | Email tồn tại và email chưa cấp | Gọi forgot-password | 503 RECOVERY_UNAVAILABLE đồng nhất, không báo gửi thành công. | M (sau tuần 2) | NOT TESTED |

## Định danh và quy tắc giữ nguyên từ v0.3

| ID | Điều kiện | Dữ liệu | Bước thực hiện | Kết quả mong đợi | Ưu tiên | Trạng thái |
| --- | --- | --- | --- | --- | --- | --- |
| ID-01 | Sinh viên đã cấp username trong MySQL | identifier "067206000001" và mật khẩu đúng | Login, gọi me bằng Access JWT | 200 và cả hai response trả identifier giữ số 0 đầu, id ánh xạ user_id, role STUDENT do Backend lấy từ DB. | M | NOT TESTED |
| ID-02 | Có tài khoản mẫu và không tồn tại MSSV thử nghiệm | MSSV chưa cấp; MSSV hợp lệ với mật khẩu sai | Gọi login riêng từng request | Cùng 401 INVALID_CREDENTIALS, không cấp token, không tạo user. | M | NOT TESTED |
| ID-03 | Đã có sinh viên và Admin cấp sẵn | Cặp identifier hợp lệ; sau đó cùng body có thêm role ADMIN | Login cho từng loại tài khoản, gửi lại với trường role tự khai | Success trả role chính xác từ DB; request thêm role bị 400, không cấp quyền. | M | NOT TESTED |
| ID-04 | Email trường được liên kết với tài khoản khác chuỗi suy ra từ MSSV | Email đã lưu, email cùng domain tự ghép từ MSSV, email ngoài domain | Login thử bằng email, sau đó gửi forgot-password từng email | Login bằng email bị từ chối. Email sai domain nhận 400 recovery. Hai email đúng domain nhận cùng 202, chỉ địa chỉ đã liên kết đủ điều kiện có thư. | M (recovery sau tuần 2) | NOT TESTED |

## Ca bổ sung v0.4

| ID | Tình huống | Tiêu chí đạt | Mốc | Kết quả |
|---|---|---|---|---|
| V04-01 | Bảo trì bật, SYSTEM_ADMIN đã hết phiên | Web maintenance login/refresh/me và tắt bảo trì được; actor/scope/kết quả được audit; user thường và maintenance token vào chat bị chặn | Tuần 2 | NOT TESTED |
| V04-02 | Hai quản trị gửi PUT cùng expectedVersion và client đang Pending | Một update thắng, update còn lại 409; trạng thái công khai tối thiểu, không chứa lý do; client chỉ thử gửi sau enabled=false | Tuần 2 | NOT TESTED |
| V04-03 | REST và STOMP đồng thời hết access, hai tab Web | Một refresh mỗi phiên, phân biệt 401 terminates và 403 task denied; auth lỗi tạm thời giữ phiên | Tuần 2 | NOT TESTED |
| V04-04 | Mất mạng, timeout, 429, 503, 5xx và proxy không JSON | Không logout, không mất nháp, tôn trọng Retry-After và hiển thị thử lại có giới hạn | Tuần 2 | NOT TESTED |
| V04-05 | Rotation mất response trước/sau commit hoặc mobile bị kill trước SecureStore | Không tạo nhánh refresh thứ hai; khôi phục nếu credential hiện hành vẫn khả dụng, nếu không thì xin login lại sau kết luận terminal | Tuần 2 | NOT TESTED |
| V04-06 | Logout đua refresh với response/Set-Cookie đến muộn | UI không tạo lại phiên, dọn cookie theo chính sách và không báo đã thu hồi nếu offline; phiên khác giữ nguyên | Tuần 2 | NOT TESTED |
| V04-07 | Mobile+Origin, mobile+cookie phiên, cookie phụ, Web+Bearer refresh, lỗi kép | 403 cho Origin ưu tiên, 400 trộn kênh, cookie phụ không ảnh hưởng; không mutate phiên | Tuần 2 | NOT TESTED |
| V04-08 | Nhiều vòng refresh, app mở lại với/không Remember Me | sessionExpiresAt và sessionScope giữ nguyên. Không dùng refresh quá hạn và không lưu ngoài chính sách nền tảng | Tuần 2 | NOT TESTED |
| V04-09 | Silent drop, Wi-Fi ↔ 4G, app foreground, hết 5 retry | Ghi T0/Td/Tr/Ta/Tp; readiness mục tiêu ≤10 giây theo mốc duyệt; không ép reconnect khi vẫn offline/forbidden | Tuần 2 và AT | NOT TESTED |
| V04-10 | UTC và ID lớn, Unicode/emoji, JSON escape | String giữ nguyên mọi ID/seq, timestamp UTC Z, đúng giới hạn 4.000 code point và 32 KiB body | Tuần 2 | NOT TESTED |
| V04-11 | Refresh sai scope, downgrade, lock/unlock, thay tài khoản | Không nâng quyền bằng header. Phiên cũ không hồi phục khi unlock. Queue/cache không xuất hiện ở tài khoản khác | Tuần 2 và RBAC | NOT TESTED |
| V04-12 | Email đã verify của ba role thường, role kép quản trị, bị khóa/đổi email trong flow | Chỉ role thường đủ điều kiện nhận OTP; public response đồng nhất; check lại khi reset; không tự mở khóa | Sau tuần 2 | NOT TESTED |
| V04-13 | OTP resend, cạn budget, reset thành công, gửi thông báo lỗi | OTP cũ bị thay, budget không reset, tiêu thụ đúng một lần, thu hồi mọi phiên và credential, thông báo sau commit | Sau tuần 2 | NOT TESTED |
| V04-14 | Đổi thường, đổi bắt buộc và quên mật khẩu | Credential tách biệt, 422 không tiêu thụ, không truy cập chat bằng credential giới hạn, đổi thành công login lại | Sau tuần 2 | NOT TESTED |
| V04-15 | Client cũ và mới hoạt động song song | Client legacy không nhận seq; cursor profile xác nhận hai phía, client mới bỏ qua field additive outbound, inbound từ chối field lạ | Sau tuần 2 | NOT TESTED |
| V04-16 | ACK mất, primary gãy sau commit, secondary xử lý lại | Một bản ghi theo messageId, quyền tái kiểm, ACK trả kết quả commit gốc, bù tin đến và không báo Delivered/Read sai | Sau tuần 2 | NOT TESTED |
| V04-17 | Live xen history, cursor hết hạn, receipt đảo thứ tự, đọc nhiều thiết bị | Dedup theo messageId, sắp seq, cursor hết hạn 409 và reload snapshot, unread/read marker ổn định | Sau tuần 2 | NOT TESTED |
| V04-18 | Reload, process death, mất quyền giữa queue, P2P rồi sync | Pending khôi phục theo account; mất quyền ngừng gửi; ACK_PERSISTED không thành SENT_SERVER; reauthorize khi sync | Sau tuần 2 | NOT TESTED |
| V04-19 | Tệp gián đoạn, hủy, bảo trì, sai quyền/loại/cỡ | Retry idempotent, tài nguyên tạm được dọn, tải mới bị chặn theo quyền/bảo trì | File | NOT TESTED |
| V04-20 | Gọi bận/rớt mạng, cùng hangup hoặc từ chối mic/cam | Trạng thái terminal không trùng, BUSY giải phóng, không phát media trái quyền | Gọi 1-1 | NOT TESTED |
| V04-21 | Chuyển Owner đồng thời, task bị đổi/xóa, deadline khác múi giờ | Ownership nguyên tử, quyền assignee, version conflict, cache bị giới hạn lại sau mất membership | Workspace/Task | NOT TESTED |
| V04-22 | Role thay đổi liên instance, cấp account và backup/restore xung đột | Backend kiểm RBAC từng thao tác, audit an toàn, restore cô lập có đối chiếu dữ liệu; Admin không đọc chat mặc định | Admin/Failover | NOT TESTED |
| V04-23 | HTTPS/WSS trên Web, Android/iOS emulator và máy thật | Cùng endpoint/phản hồi hợp đồng, cấu hình debug không vào release, mobile thuần Admin hướng sang Web | Tuần 2 | NOT TESTED |

| ID | Tình huống | Tiêu chí đạt | Mốc | Kết quả |
|---|---|---|---|---|
| V04-24 | Harness ngắt mạng, silent drop, failover và access hết hạn trước readiness | Ghi T0/Td/Tr/Ta/Tp bằng probe độc lập, báo Tp−T0 cùng readiness; ghi rõ test dùng mốc PM đã duyệt; giữ mức 10 giây | Tuần 2 hoặc AT theo kịch bản | NOT TESTED |
| V04-25 | SMTP lỗi trước/sau 202, gửi lại lúc 59/60 giây, cạn quota account/IP | 503 đồng nhất khi kênh không khả dụng trước tiếp nhận; sau 202 không nói đã gửi; OTP cũ invalid khi thay; 429 IP; ngân sách sai không reset khi resend | Recovery | NOT TESTED |
| V04-26 | Quản lý account, tạo group và Workspace sau khi Lead duyệt wire | Lệnh quản trị có RBAC/audit; create idempotent không trùng, chỉ người đủ quyền trở thành Owner; Web/mobile không giả định endpoint chưa duyệt | Tuần 2 nếu được chốt theo kế hoạch SRS | NOT TESTED |
