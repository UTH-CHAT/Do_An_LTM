# API Contract v0.3 — UTH CHAT

**DRAFT / PROPOSED · Chờ phê duyệt · NOT IMPLEMENTED**

Một Backend dùng chung cho Nhóm 3 (Backend và Web), Nhóm 9 (Android) và Nhóm 11 (iOS). Ưu tiên tích hợp đăng nhập và thử STOMP với tin nhắn văn bản mẫu. Các endpoint và payload ở đây là hợp đồng dự thảo. `PROPOSED` chờ review, `APPROVED` chỉ dùng sau khi người có thẩm quyền duyệt, `IMPLEMENTED` cần mã nguồn, `NOT TESTED` là chưa chạy và `PASSED` cần kết quả thực tế.

## Tệp hợp đồng

| Tệp | Vai trò |
| --- | --- |
| [openapi.yaml](openapi.yaml) | OpenAPI 3.1 cho login, hồ sơ trong phiên, refresh, logout và bốn API đổi/khôi phục mật khẩu. |
| [realtime-protocol.md](realtime-protocol.md) | Kết nối STOMP, phân quyền, thử gửi văn bản, ACK và reconnect. |
| [asyncapi-envelope.schema.json](asyncapi-envelope.schema.json) | Envelope JSON Schema 2020-12. Validate root để giữ tương thích v1.0 hoặc chọn `#/$defs/week2Inbound`, `#/$defs/week2Outbound` cho phạm vi tuần 2. `#/$defs/week2AckPersisted` dành cho peer ở mốc sau. |
| [payloads/](payloads/) | Schema dùng lại cho MESSAGE, ACK và ERROR. Khi nạp schema, đăng ký file nội bộ theo `$id` rồi resolve `$ref` theo URI. Bật format validation cho UUID/date-time. |
| [TEST_CASES.md](TEST_CASES.md) | Kịch bản và dữ liệu mẫu để kiểm thử contract và tích hợp. |

## Định danh đã được PM chốt

| Frontend | API | MySQL |
| --- | --- | --- |
| Sinh viên: Mã số sinh viên | POST /api/v1/auth/login, identifier dạng string | Tra username (VARCHAR UNIQUE), lưu MSSV nguyên văn như 067206000001, giữ số 0 đầu. |
| Admin: Tên đăng nhập | Cùng endpoint và trường identifier | Tra cùng cột username (VARCHAR UNIQUE) bằng tên đăng nhập đã cấp. |
| Email sinh viên | Dùng cho tìm kiếm, liên hệ và recovery. Login không chấp nhận email. | Dùng email UNIQUE đã liên kết với tài khoản, domain chính xác @ut.edu.vn. Không suy ra email từ MSSV. |

Backend xác định role từ tài khoản đã cấp và giữ user_id làm PK. Không thêm cột student_id hoặc mssv. Không quy định độ dài MSSV cố định; giữ định danh dạng chuỗi xuyên suốt. Ví dụ MSSV chỉ dùng minh họa.

## REST và chính sách phiên dự thảo

| API | Credential | Dữ liệu chính |
| --- | --- | --- |
| `POST /api/v1/auth/login` | Tài khoản cấp sẵn | JSON `identifier`, `password`, `rememberMe`. Trả access JWT và hồ sơ tối thiểu. |
| `GET /api/v1/users/me` | `Authorization: Bearer <access-jwt>` | Trả `id`, `identifier`, `displayName`, `roles`. |
| `POST /api/v1/auth/refresh` | Refresh credential | Cấp access JWT mới và xoay refresh. Không gửi body. |
| POST /api/v1/auth/logout | Refresh credential hiện tại nếu có | Thu hồi phiên hiện tại, 204 không body. |
| POST /api/v1/auth/forgot-password | Email trường | 202 chung cho mọi email hợp lệ về định dạng. |
| POST /api/v1/auth/verify-otp | Email trường và OTP | 200 với Reset Token nếu OTP hợp lệ. |
| POST /api/v1/auth/reset-password | Reset Token | Đặt mật khẩu mới, thu hồi tất cả phiên và credential recovery, 204. |
| POST /api/v1/auth/change-password | Access JWT và mật khẩu hiện tại | Đổi mật khẩu trong phiên, đề xuất thu hồi toàn bộ phiên, 204. |

- **Input.** Trim identifier, giữ nguyên password và gửi boolean rememberMe. Sinh viên dùng MSSV là chuỗi giữ số 0 đầu, không áp độ dài MSSV cố định. Admin dùng tên đăng nhập. Email trường dùng để tìm kiếm, liên hệ hoặc khôi phục. Backend tra duy nhất qua username của tài khoản cấp sẵn trong MySQL, kiểm mật khẩu Argon2id và lấy quyền từ dữ liệu server. Không đăng ký tự do hay tạo tài khoản khi login. Chính sách đăng nhập của các vai trò khác cần PM xác nhận.
- **Web.** Gọi qua cùng origin HTTPS, với `X-Auth-Client: web` trên login/refresh/logout. Browser tự gắn `Origin` cho POST; Backend yêu cầu đối chiếu khớp origin HTTPS đã cấu hình, kể cả login. Phát refresh trong cookie `__Host-uth_refresh` với `Secure; HttpOnly; SameSite=Lax; Path=/` và không có Domain. Access JWT giữ trong bộ nhớ. Khi cấu hình dev chạy khác cổng, nhóm Web đề xuất proxy cùng origin thay vì nới CORS/cookie.
- **Android và iOS.** Cùng các endpoint, dùng `X-Auth-Client: mobile`. Login/refresh trả refresh trong JSON. Mobile dùng Bearer refresh opaque riêng cho refresh/logout; các request này không gửi cookie Web. Backend từ chối nhánh mobile nếu có Origin hoặc cookie Web. Không ghi các credential vào dữ liệu chẩn đoán. Khi chọn ghi nhớ, lưu refresh bằng Expo SecureStore.
- **Thời hạn.** Access tối đa 900 giây, refresh có hiệu lực tuyệt đối tối đa 7 ngày tính từ lúc tạo phiên, theo SRS §7. Rút ngắn access theo thời hạn phiên còn lại. `rememberMe=false` dùng session cookie với Web và bộ nhớ tiến trình với Mobile; `true` cho phép giữ credential tối đa theo phần thời gian còn lại. Xoay refresh không kéo dài phiên. Sau reload trong cùng phiên browser, Web có thể gọi refresh với cookie.
- **Refresh và thu hồi.** JWT được Backend xác minh qua thư viện hiện có với thuật toán đã cấu hình, chữ ký, `iss`, `aud`, `sub`, `exp` và định danh phiên `sid`. Chốt tên issuer/audience và chính sách xác thực khóa qua cấu hình triển khai. REST và STOMP kiểm phiên, trạng thái tài khoản và quyền hiện hành. Backend thay `token_hash` nguyên tử trên cùng phiên thông qua điều kiện token cũ còn hiệu lực; refresh cũ mất hiệu lực. Client điều phối một refresh mỗi phiên, phối hợp giữa tab Web, và tuần tự hóa logout với refresh. Nếu mất response xoay token và không có credential hiện hành, yêu cầu đăng nhập lại. Khi logout thành công, access và refresh của phiên cũ mất quyền; phiên của thiết bị khác không đổi trừ khi có thao tác khóa/vô hiệu hóa. Khi offline chỉ xác nhận đã xóa local, không báo server đã thu hồi. Phiên bị khóa/thu hồi phải ngừng nhận dữ liệu mới.
- **Lỗi và dữ liệu.** Dùng `code` để phân nhánh, `X-Request-Id` để tra soát, `Retry-After` khi 429. Login sai, ngoài danh sách hoặc bị khóa dùng một phản hồi chung. Không trả email, password hash, token hash, mã cột nội bộ hoặc thông tin vận hành trong hồ sơ. Response xác thực chỉ chứa credential cần thiết để client dùng phiên, với `Cache-Control: no-store`. Log không ghi password, cookie hoặc JWT. Ngưỡng chống thử sai và giới hạn lưu lượng chờ duyệt. Tài khoản có `must_change_password` chỉ nhận `PASSWORD_CHANGE_REQUIRED` sau xác minh mật khẩu. Luồng đổi/khôi phục đã đặc tả để triển khai sau đăng nhập cơ bản. Fixture tuần 2 dùng tài khoản không bị cờ bắt đổi.

## Khôi phục và đổi mật khẩu sau mốc đăng nhập

1. Client gửi email `@ut.edu.vn` đến `forgot-password`. Backend kiểm tra domain chính xác và đối chiếu email đã liên kết trong MySQL, chỉ gửi cho sinh viên đang hoạt động đủ điều kiện. Tài khoản có quyền quản trị, kể cả đa vai trò, dùng kênh Admin hỗ trợ theo SRS. Tất cả email hợp lệ về cú pháp nhận cùng 202 và body. Xử lý mail bất đồng bộ và giữ đặc tính thời gian phản hồi tương đương. Yêu cầu sai định dạng nhận 400, giới hạn IP độc lập tài khoản nhận 429. Cooldown, quota tài khoản, trạng thái tài khoản và lỗi gửi riêng lẻ không làm đổi phản hồi 202. Nếu toàn bộ kênh recovery chưa bật, trả 503 đồng nhất.
2. Backend dùng bộ sinh số ngẫu nhiên mật mã để tạo OTP sáu chữ số dạng chuỗi, hiệu lực 300 giây. Chỉ gửi lại sau ít nhất 60 giây. Lần gửi mới thay mã cũ nguyên tử, đồng thời tránh tái cấp cùng giá trị với mã vừa bị hủy trong cửa sổ khôi phục. Tối đa 5 lần xác thực sai mỗi mã; thêm ngân sách thử theo tài khoản/cửa sổ xuyên các lần gửi lại, đề xuất tối đa 5 lần sai tổng cộng trong cửa sổ khôi phục. Cooldown, cửa sổ và quota gửi áp dụng theo tài khoản và IP, không reset qua resend. PM/Lead xác nhận độ dài cửa sổ và ngưỡng IP/quota gửi. Lưu OTP dưới dạng đã bảo vệ, ví dụ HMAC với khóa bí mật server và ràng buộc với challenge. Không trả OTP, lưu rõ trong DB hoặc ghi vào log.
3. `verify-otp` nhận email và OTP. Lỗi OTP sai, hết hạn, đã dùng, bị thay hoặc tài khoản không đủ điều kiện dùng cùng lỗi công khai. Với OTP hợp lệ, tiêu thụ OTP và cấp Reset Token ngẫu nhiên opaque trong cùng giao dịch. Token này có TTL 300 giây, dùng một lần, giới hạn đúng tài khoản/mục đích, lưu dấu vết/hash phía server và giữ token phía client trong bộ nhớ. Access JWT dùng cho REST nghiệp vụ/STOMP, refresh dùng cho refresh/logout, OTP chỉ dùng để xác minh, Reset Token chỉ dùng cho reset-password.
4. `reset-password` nhận Reset Token qua Bearer, so khớp hai mật khẩu mới, áp chính sách mật khẩu và băm Argon2id. Tiêu thụ token, cập nhật mật khẩu, xóa cờ bắt đổi nếu phù hợp, thu hồi mọi phiên và vô hiệu OTP/Reset Token còn lại trong một giao dịch. Các request đồng thời chỉ có một kết quả thành công. Đồng bộ thao tác tạo/refresh phiên với đổi mật khẩu hoặc khóa để phiên dùng credential cũ không được tạo sau commit. Sau commit, đóng socket bị thu hồi, gửi thông báo đổi mật khẩu qua email đã liên kết và yêu cầu đăng nhập lại bằng MSSV. Không cấp token đăng nhập từ reset. Lỗi gửi thông báo sau commit không đảo ngược việc đổi mật khẩu.
5. `change-password` dùng Access JWT và mật khẩu hiện tại, kiểm tra hai trường mật khẩu mới, băm Argon2id và đề xuất thu hồi toàn bộ phiên, gồm phiên gọi, cùng credential recovery. Đi theo quy trình Admin hiện hành khi tài khoản chưa có access hợp lệ vì cờ bắt đổi mật khẩu. Quy trình hỗ trợ của Admin tiếp tục theo FR-AUTH-05; tự reset cho Admin cần chính sách riêng được duyệt.

**SMTP:** Đề xuất Spring Boot Mail qua SMTP Server hoặc nhà cung cấp email, dùng cấu hình runtime như `SPRING_MAIL_HOST`, `SPRING_MAIL_PORT`, `SPRING_MAIL_USERNAME` và `SPRING_MAIL_PASSWORD`. Secret đi qua môi trường hoặc secret store. Trạng thái gửi mail thật là **NOT IMPLEMENTED / BLOCKED** cho đến khi có dịch vụ, địa chỉ gửi và mailbox test được phép; chưa xác nhận quyền sử dụng SMTP của UTH. [OWASP Forgot Password Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html)

## Môi trường tích hợp và fixture dự kiến

- Dùng chung Spring Boot và MySQL cho Web, Android, iOS. Mặc định local Backend cổng 8080, Web cổng 5173. Cấu hình API/WSS base URL theo môi trường; Web dev có thể proxy cùng origin, Mobile lấy địa chỉ backend từ cấu hình của thiết bị/emulator. Không hardcode IP. Môi trường triển khai dùng HTTPS/WSS.
- Dữ liệu seed đề xuất: ba sinh viên hoạt động, trong đó một MSSV có số 0 đầu, một Admin, một tài khoản bị khóa, một hội thoại 1-1, một hội thoại nhóm ba thành viên và tin nhắn mẫu. Email thử OTP phải là mailbox thử nghiệm được phép thuộc domain trường hoặc mail sink trong môi trường cô lập. Dùng dữ liệu giả, chưa triển khai seed.

## Đề xuất cập nhật tài liệu nguồn

| Tài liệu | Đề xuất cần duyệt |
| --- | --- |
| SRS FR-AUTH-05 | Giữ đổi mật khẩu và Admin hỗ trợ. Bổ sung self-service OTP chỉ cho sinh viên, tiêu chí phản hồi đồng nhất, OTP/Reset Token dùng một lần, thu hồi tất cả phiên và test đăng nhập lại. |
| Use Case | Thêm ca Sinh viên khôi phục mật khẩu bằng email trường, tách khỏi đổi mật khẩu trong phiên và Admin hỗ trợ. Bổ sung các luồng sai, hết hạn, khóa và gửi lại. |
| Activity / Sequence | Mô tả nhánh 202 chung, xử lý mail bất đồng bộ, giao dịch dùng OTP/Reset Token một lần và bước thu hồi REST/WSS sau commit. |
| ERD | Hiện chỉ thấy username/email unique và bảng phiên, chưa có MSSV chuyên biệt hoặc dữ liệu recovery. PM chốt giữ user_id làm PK, lưu MSSV nguyên văn trong username VARCHAR UNIQUE, dùng luôn username cho Admin và giữ email UNIQUE đã liên kết. Đề xuất mô hình recovery theo account, dấu vết OTP/reset credential, TTL, lần thử xuyên resend, thời điểm tiêu thụ/thu hồi, và cơ chế đảm bảo thu hồi phiên khi mật khẩu đổi. Không áp migration trong nhiệm vụ này. |
| README tổng | Rà soát cấu trúc ba nhóm và Backend dùng chung. Quy mô kế hoạch 15 thành viên được ghi tại nguồn kế hoạch, README tổng giữ cách trình bày không ghi quân số theo yêu cầu trước. Khi bổ sung hướng dẫn triển khai, bảo trì do SYSTEM_ADMIN bật/tắt, chặn đăng nhập/giao dịch/lượt tải mới theo SRS final. |


## Đối chiếu nguồn và khác biệt

Đã đọc SRS final v1.9 §2, §3, §5–§8, §10, §12 và hai bản nhiệm vụ tuần 2. Đã đọc tab ERD từ metadata diagrams.net của hai bản PNG local `UTHCHAT-ERD.drawio (2).png` và `UTHCHAT-ERD.drawio (3).png`. Hai bản ERD nằm ngoài repo, chưa có migration đối chiếu. Các tài liệu nguồn local không được đưa vào bộ contract.

| Chủ đề | Quan sát | Cách xử lý trong bản nháp |
| --- | --- | --- |
| Nền tảng và tuần 2 | Word SRS ghi Web/Android, PM đã xác nhận iOS cùng phạm vi. SRS đặt nhắn tin đầy đủ ở tuần 3, các bản nhiệm vụ tuần 2 yêu cầu kết nối và gửi mẫu. Hai bản kế hoạch tuần 2 ghi mốc demo khác nhau (24/12 và 26–27/12). Kế hoạch cũ còn ghi hỏi về TCP/UDP, nhiệm vụ tuần 2 ghi dùng thư viện được. | Cả ba dùng hợp đồng chung. Tuần 2 chỉ thử văn bản, ACK và quyền cơ bản. PM xác nhận mốc demo và ghi lại căn cứ môn học nếu cần. Không coi nội dung lịch là bằng chứng đã triển khai. |
| Đăng nhập | `web/src/services/login.ts` có `loginStudent` / `loginAdmin` với ba trường input trùng nhau, role `student/admin`, trả `ok/account` hoặc `ok:false`, thiếu session. `LoginPage.tsx` trim identifier và có hai tab; `LoginPortalPage.tsx` giữ phiên demo trong bộ nhớ, UI dùng displayName hoặc identifier. ERD có username/email unique, thiếu cột MSSV chuyên biệt và có liên kết user–role nhiều-nhiều. | Một endpoint, `roles[]`, ID opaque dạng chuỗi và username phía server. Web phải viết adapter ở giai đoạn triển khai. PM đã chốt lookup duy nhất theo username, lưu MSSV nguyên văn cho sinh viên. Leader xác nhận quy tắc cấp tên đăng nhập để tránh trùng trong cùng cột UNIQUE và điều hướng đa vai trò. |
| Phiên quản trị | TODO trong Web đề cập MFA như điểm tích hợp. SRS đưa TOTP sang S. ERD có `session_id`, `token_hash`, `expires_at`, `is_revoked`, chưa thấy cơ chế lịch sử xoay hoặc hàng đợi sự kiện phiên. | Dự thảo xoay cùng phiên với hash hiện hành và thu hồi theo sid. Không thêm MFA/chọn thiết bị trong contract tuần 2. Xác nhận chính sách replay/lost response, giao dịch và đóng socket liên instance trước tích hợp. |
| Hội thoại và người gửi | `mockChat.ts` và màn hình `ConversationList.tsx`/`ChatWorkspace.tsx` dùng ID giả `u-me`/`dm-…`/`grp-…`, `isGroup`, tên, preview, chuỗi giờ, unread và thuộc tính UI cục bộ. ERD dùng PK số, `conversation_type`, membership gồm `member_role`, `joined_at`, `left_at`, `last_read_seq`. | `conversationId` do server cấp dưới dạng chuỗi của PK. Backend suy ra người gửi và quyền, phân biệt vai trò hệ thống với OWNER/MEMBER. Danh sách/hồ sơ hội thoại, unread và history cursor chưa đặc tả. Demo dùng hội thoại seed. |
| Tin nhắn, phân trang và receipt | `ChatWorkspace.tsx` sinh `local-…`, ghi trực tiếp localStorage; `ChatPanel.tsx` dùng `mine`, `seen`, avatar và giờ hiển thị. ERD có `message_id` BIGINT, `client_msg_id` UUID unique, `sender_id`, `seq`, `sent_at` và receipt theo user/tin. Bản ERD (3) gắn nhãn `conversation_id, seq` FK ở bảng tin, bản (2) ghi `conversation_id` FK. Ràng buộc sequence/receipt chưa có DDL xác nhận. | Wire `messageId` ánh xạ `client_msg_id`, không đưa PK BIGINT ra wire trong tuần 2. `mine` suy từ senderId và ID phiên; giờ render từ timestamp server; `seen` chờ receipt hợp lệ. PM/Backend Lead chốt ý nghĩa FK/unique của sequence và khóa receipt để làm cursor ở mốc sau. |
| Tính năng mock mở rộng | Mock có reaction/reply, chuyển tiếp, tệp, thu hồi, ghim, danh bạ và họp. Gọi tài nguyên qua REST hoặc STOMP thật chưa thấy. `backend/`, hai thư mục mobile hiện chỉ có README trong snapshot, infra chỉ khai báo MySQL/Redis/MinIO. | Tách backlog và giữ nguyên mock. Không lấy field UI làm nguồn xác thực hoặc tuần tự hóa nguyên object mock vào socket. |
| Envelope | Scope cũ tham chiếu SRS v1.5 và thiếu iOS; root đòi `conversationId` kể cả với control, còn `messageId` chưa bắt buộc theo type. | Tham chiếu SRS v1.9 §6 và iOS. Giữ root và toàn bộ enum cũ; profile opt-in ép UUID theo event và dùng `_control` cho heartbeat/lỗi. Không bắt profile mới lên payload cũ mà chưa được phê duyệt. |

## Bàn giao và triển khai theo nhóm

Hai nhóm Mobile dùng chung một project React Native + TypeScript. Cả ba nền tảng dùng một Spring Boot Backend và MySQL chung. Các Leader tự phân công từng thành viên.

**Tuần 2:** Spring Boot Core, MySQL và dữ liệu mẫu, login MSSV, JWT, me, refresh, logout, kết nối WebSocket và gửi nhận tin nhắn mẫu. Triển khai OTP sau khi đăng nhập ổn định và cấu hình được SMTP. SMTP hiện chưa được cấu hình thực tế.

- **Backend, Nhóm 3.** Review OpenAPI và mapping ERD trước. Dựng xác thực/phiên và hội thoại seed trên `dev/backend`. Dùng Spring simple broker, với PING/PONG xác nhận queue của phiên đã hoạt động. Áp dụng schema riêng theo hướng inbound/outbound; enforce phiên, membership, idempotency và xác nhận sau commit. Áp dụng lookup username đã chốt và kiểm thử kênh phiên trước khi ba client tích hợp.
- **Web, Nhóm 3 — Phan Viết Vỹ (PM, Leader và Frontend Web).** Chuẩn bị adapter tại các điểm login và demo chat; giữ dữ liệu mock đến khi có test environment. Tách lỗi trường dữ liệu khỏi lỗi đăng nhập và rate limit. Dùng role server để điều hướng, JWT trong bộ nhớ, refresh cookie theo cùng origin. Không mượn thông tin từ tab để cấp quyền.
- **Android, Nhóm 9 — Leader Lê Thị Diệu Mẫn.** Phụ trách React Native Core, navigation, Authentication Client, REST API Client dùng chung và build/test Android. Dùng OpenAPI chung cho login/profile/session; thực hiện single-flight refresh, clear on logout, xử lý lifecycle và SecureStore theo chính sách ghi nhớ. Chạy test Web ↔ Android rồi đối chiếu với iOS.
- **iOS, Nhóm 11 — Leader Nguyễn Hoàng Phúc.** Phụ trách component Mobile dùng chung, giao diện hội thoại/chat, client WebSocket/STOMP dùng chung và build/test iOS. Dùng cùng OpenAPI, Envelope và hai destination gửi với Android. Đối chiếu hội thoại, Sender ID, timestamp và trạng thái Pending/Sent; chạy trên thiết bị/simulator khi môi trường cho phép.
- **Review.** Mọi thay đổi contract đi qua PR với review của PM, Backend Lead và cả hai Leader Mobile; Web thuộc Nhóm 3 và review ảnh hưởng adapter. Nêu giả định, thay đổi tương thích, ví dụ và kịch bản test trong PR. Nếu đổi trường bắt buộc hoặc ngữ nghĩa, phải thống nhất chiến lược phiên bản và chuyển đổi trên ba nền tảng trước merge.

## Cần PM và các Lead duyệt

1. Tên endpoint, prefix `/api/v1` và `/ws/v1/realtime`, hướng queue riêng, domain/origin/virtual host cho môi trường thử.
2. Quy tắc cấp username Admin để tránh va chạm với MSSV trong cùng cột UNIQUE, điều hướng đa vai trò, chính sách mật khẩu, ngưỡng lock/rate limit và budget recovery. Mapping MSSV vào username đã được PM chốt.
3. Cookie Web, refresh opaque Mobile, thời hạn 15 phút/7 ngày, `rememberMe`, xoay refresh và đổi phiên khi mất response. Xác nhận cách thu hồi nhất quán giữa REST và WSS.
4. ERD bản được chọn, ý nghĩa `conversation_id, seq`, mapping `client_msg_id`, ràng buộc receipt, tên field thời gian và chiến lược outbox/fanout cho mốc đầy đủ.
5. Profile schema opt-in, cách xử lý `_control` và retry/heartbeat. Chốt mốc kiểm thử/AT và dữ liệu seed. Duyệt bổ sung receipt, lịch sử/cursor, RTCDataChannel, WebRTC signaling, attachment và quản trị theo ưu tiên SRS. Duyệt mở rộng FR-AUTH-05 và kênh gửi email trước khi triển khai OTP.

Nguồn chuẩn [OpenAPI 3.1](https://spec.openapis.org/oas/v3.1.0), [JSON Schema conditionals](https://json-schema.org/understanding-json-schema/reference/conditionals).
