# API Contract v0.4 — UTH CHAT

**0.4.0-draft · Chờ leader review · NOT IMPLEMENTED / NOT TESTED runtime**

Nguồn nghiệp vụ là SRS v1.10 và Use Case do PM lưu kèm đợt review. Xem cách nhận bản Word ở [báo cáo bàn giao](CHANGE_REPORT_v0.4.md). OpenAPI Specification giữ **3.1.0**, REST prefix giữ **/api/v1**, Realtime giữ **protocolVersion 1.0**. Các endpoint có mốc sau tuần 2 được đặc tả cho tích hợp sau. UI Web hiện dùng mock và chưa chứng minh API chạy thật.

## Tài liệu

| Tệp | Nội dung |
|---|---|
| [OpenAPI](openapi.yaml) | REST auth, phiên, hồ sơ tối thiểu, recovery, đổi bắt buộc, maintenance, lịch sử, bù tin và cuộc gọi hiện tại. |
| [Realtime](realtime-protocol.md) | STOMP, lifecycle, heartbeat, ACK, reconnect, profile lịch sử/P2P. |
| [Envelope](asyncapi-envelope.schema.json) | JSON Schema 2020-12 với profile inbound, outbound và cursor. |
| [MESSAGE](payloads/message.schema.json), [ACK](payloads/acknowledgement.schema.json), [ERROR](payloads/error.schema.json), [CALL](payloads/call.schema.json) | Schema payload theo chiều truyền. |
| [Module và mốc](MODULE_PROFILES.md) | Backlog có phạm vi, ràng buộc và nghiệm thu cho các module tiếp theo. |
| [Test plan](TEST_CASES.md) | Các ca tích hợp và bảo toàn hành vi. |
| [Đối chiếu 36 mục](CHANGE_REPORT_v0.4.md) | Quyết định, thay đổi, tương thích và kết quả kiểm tra. |

## Định danh và môi trường

- Login nhận identifier string trim hai đầu và tra duy nhất username đã cấp. Sinh viên giữ MSSV và số 0 đầu. Giảng viên, nhân viên và admin dùng username đã cấp. Email chỉ dùng cho recovery và nghiệp vụ được phép. Không suy ra email từ identifier. Giữ nguyên mật khẩu nhập, kể cả khoảng trắng. Role do server cấp.
- ID user/conversation và seq được serialize là chuỗi. Dạng DB ID hiện hành là thập phân dương. Client coi ID là opaque, không ép số. Phân biệt requestId theo lần gửi và messageId ổn định.
- Web dùng cùng origin HTTPS, proxy dev chỉ có trong môi trường dev. Backend Lead cấp một base URL HTTPS/WSS và STOMP virtual host thử nghiệm truy cập được từ Web, Android emulator và thiết bị thật, iOS simulator và thiết bị thật. Không hardcode localhost máy host trên mobile. Không tắt TLS validation ở release. URL và chứng chỉ môi trường chưa xác nhận.
- Android và iOS dùng chung một project React Native (Expo) ở `mobile/`. Dùng chung hành vi adapter và test vector. Mobile mở chức năng người dùng theo role được cấp. Tài khoản thuần quản trị được hướng sang Web Admin, quyền luôn do Backend kiểm tra.
- Tuần 2 dùng fixture giả và hội thoại 101/103, dùng hai tài khoản khác nhau khi demo. Không dùng dữ liệu người dùng thật. SMTP thật chưa được xác nhận. Test recovery qua mail sink hoặc mailbox thử được cấp phép.

## Phiên và hai kênh refresh

| Tổ hợp trên login/refresh/logout | Kết quả |
|---|---|
| web, Origin HTTPS đúng, cookie phiên Web theo endpoint | Kênh Web. Cookie `__Host-uth_refresh` HttpOnly, Secure, SameSite=Lax, Path=/, không Domain. |
| mobile, không Origin, refresh Bearer ở refresh/logout | Kênh Native. Login/refresh trả refresh trong JSON. |
| Origin Web sai/thiếu hoặc mobile mang Origin | 403 ORIGIN_NOT_ALLOWED. Ưu tiên xử lý Origin trước kiểm credential trộn. |
| mobile mang cookie `__Host-uth_refresh`, Web gửi Bearer refresh, hoặc login gửi refresh credential | 400 INVALID_REQUEST. Các cookie phụ không phải cookie phiên được bỏ qua. |
| refresh thiếu/sai/không còn hiệu lực khi kênh đúng | 401 REFRESH_TOKEN_INVALID. Logout đúng kênh với credential thiếu hoặc không xác định được trả 204 idempotent. |

Các POST auth khác cũng kiểm Origin theo X-Auth-Client. Bearer Access, Reset hoặc Password Change được dùng theo endpoint, không áp dụng quy tắc cấm Bearer refresh cho các credential đúng mục đích. Cookie phiên đi kèm Web không thay Access/Reset/Change Bearer.

Access tối đa 900 giây và không vượt sessionExpiresAt. Phiên tối đa 7 ngày từ login, xoay refresh giữ hạn và scope. rememberMe=false dùng session cookie Web và bộ nhớ tiến trình mobile. rememberMe=true dùng cookie có Max-Age giới hạn hoặc SecureStore mobile tới hạn server. Lưu credential mới trước khi công bố refresh thành công cho các request chờ. Giữ Web access trong bộ nhớ. Mỗi thiết bị có phiên độc lập.

Backend xoay nguyên tử trên sid dùng chung giữa các instance, dùng duy nhất một refresh hiện hành. Client single-flight theo phiên dùng chung REST và STOMP. Web điều phối các tab dùng chung cookie, chỉ chia sẻ trạng thái đồng bộ cần thiết. Logout chặn refresh mới, đóng socket và vô hiệu kết quả của lần refresh đến muộn bằng generation của phiên. Chờ lần xoay đang chạy trong giới hạn để gửi logout với credential hiện hành khi khả dụng. Phản hồi muộn không khôi phục UI hoặc STOMP. Web phải kiểm thử cookie Set-Cookie đến muộn và hoàn tất dọn cookie/thu hồi khi có kết nối. Nếu chưa xác nhận server thu hồi, chỉ thông báo đã đăng xuất trên thiết bị. Xóa credential, dữ liệu cache và queue thuộc phiên khi logout hoặc thu hồi theo SRS. Không phát lại hàng đợi của user khác.

**Quyết định lost response.** Giữ strict rotation. Grace period tăng cửa sổ reuse và gây phức tạp thu hồi liên instance. Retry idempotent cần xác thực client đủ mạnh và bảo vệ kết quả có credential. requestId/deviceId đơn thuần không đủ. Hai phương án sau vẫn ở giai đoạn đánh giá. Sau timeout, chờ single-flight và kiểm credential hiện hành, kể cả cookie Web đã đổi nhưng JS chưa nhận body. Nếu server đã xoay mà client mất credential mới, client vẫn có thể phải đăng nhập lại khi Backend xác nhận không còn credential hợp lệ. Không suy luận logout từ timeout.

## Trạng thái client và lỗi

| Tín hiệu | Hành vi chung Web, Android, iOS |
|---|---|
| Đang yêu cầu | Loading có giới hạn timeout. Sau timeout chuyển trạng thái gián đoạn và cung cấp thử lại. |
| 200 với danh sách rỗng | Empty có hướng dẫn phù hợp. 2xx chỉ báo thành công đúng phạm vi phản hồi. |
| 401 ACCESS_TOKEN_EXPIRED hoặc access thiếu/sai khi đang có phiên | Di chuyển vào refreshing, dùng một lần refresh nếu có credential phù hợp. Chỉ replay thao tác có tính idempotent hoặc đã có cơ chế chống trùng. |
| 401 REFRESH_TOKEN_INVALID | Kiểm tra generation và credential mới đã được tab/worker khác xác nhận. Khi không còn credential hiện hành, Session Expired và đăng nhập lại. |
| SESSION_REVOKED hoặc SESSION_UNAVAILABLE được Backend xác nhận | Ngừng gửi và reconnect phiên cũ, xóa dữ liệu theo tài khoản. Hướng dẫn đăng nhập lại hoặc liên hệ hỗ trợ nếu bị khóa/vô hiệu hóa. |
| 403 ACCESS_DENIED, ORIGIN_NOT_ALLOWED hoặc quyền tài nguyên mất | Forbidden. Dừng retry tự động tác vụ đó, cập nhật quyền. Lỗi origin hướng dẫn kiểm cấu hình client. |
| 403 PASSWORD_CHANGE_REQUIRED | Dẫn vào form đổi bắt buộc với credential giới hạn. Mở màn hình đăng nhập nếu credential hết hạn, đưa hướng dẫn hỗ trợ khi không thể hoàn thành. |
| Timeout, offline, 5xx hoặc proxy trả lỗi ngoài schema | Offline/Reconnecting/Error tùy kết nối. Giữ phiên và bản nháp, backoff có jitter; không tự logout. |
| 429 RATE_LIMITED | Tạm chờ theo Retry-After hoặc retryAfterSeconds, backoff nếu thiếu. Hiện thời gian thử lại khi có. |
| 503 MAINTENANCE hoặc ERROR MAINTENANCE | Giữ phiên, giữ Pending, đọc trạng thái bảo trì với backoff. Dùng Retry-After nếu có; hồi phục sau khi nhận enabled=false. |
| 503 RECOVERY_UNAVAILABLE | Giải thích kênh recovery tạm thời chưa dùng được, gợi ý thử lại hoặc Admin hỗ trợ. |
| 400/422 dữ liệu không hợp lệ | Giữ form an toàn, hiển thị lỗi trường hoặc hành động cụ thể. Không in token, nội dung lỗi kỹ thuật, hoặc dữ liệu nhạy cảm. |
| Tin mới gửi, đang chờ ACK | Pending. Hết lượt tự retry vẫn giữ tin và hiện Thử lại. Lỗi quyền/validation dừng tự gửi. Chỉ ACK phù hợp mới đổi Sent. |

## Bảo trì và khôi phục

- Web SYSTEM_ADMIN chọn login với `X-Auth-Scope: maintenance` và được Backend xác thực ngay cả khi bảo trì đang bật và phiên cũ đã hết. Phiên giới hạn chỉ me, refresh/logout đúng scope và PUT /api/v1/admin/maintenance. Không truy cập chat, recovery thông thường hay module admin khác. Backend kiểm tra role mỗi lần và ghi audit các kết quả vào kênh vận hành. Header scope không tự cấp quyền. Cookie Web cùng origin giữ một phiên hiện hành, chuyển scope phải xác nhận đổi phiên. Ứng dụng đóng socket standard trước khi chuyển.
- GET /api/v1/system/maintenance-status công khai chỉ trả enabled, updatedAt, version và nếu có thông báo. Không trả lý do nội bộ, người vận hành hoặc thông tin tài khoản. Dùng conditional update expectedVersion ở PUT, sự kiện audit ghi bền cùng kết quả. 503 chỉ có Retry-After khi có ước lượng phù hợp. Disable bảo trì không tự đăng nhập hoặc đổi trạng thái Pending thành Sent.
- Người dùng STUDENT, LECTURER, STAFF có email EDU @ut.edu.vn đã liên kết, xác minh và tài khoản còn hoạt động được tự khôi phục. Tài khoản có ADMIN/SYSTEM_ADMIN kể cả đa vai trò dùng kênh hỗ trợ có kiểm quyền và audit. Không gửi mật khẩu rõ. Không tự mở khóa hoặc kích hoạt tài khoản bằng reset.
- Quên mật khẩu dùng `forgot-password → verify-otp → reset-password`. 202 chỉ là tiếp nhận yêu cầu, phản hồi đồng nhất cho email đúng cú pháp dù tài khoản không đủ điều kiện hoặc bị cooldown. OTP sáu chữ số, TTL 300 giây, gửi lại tối thiểu sau 60 giây. OTP cũ mất hiệu lực khi thay thành công. Giới hạn 5 lần sai tổng cộng trong một cửa sổ challenge, resend không reset ngân sách. Backend Lead chốt quota theo IP/tài khoản và thời hạn cửa sổ trước mở SMTP. Dùng rate limit độc lập tài khoản cho 429 công khai.
- verify-otp tiêu thụ OTP rồi cấp Reset Token TTL 300 giây. Giữ token trong bộ nhớ, không log hay dùng làm Access/Refresh. Lưu credential phía server dạng đã bảo vệ. Khi reset, kiểm trạng thái, role và email đã xác minh còn đúng trong cùng giao dịch đổi mật khẩu/thu hồi toàn bộ phiên và credential liên quan. Sau commit gửi thông báo, lỗi gửi thông báo không đảo ngược reset. W/A/I dùng cùng form nhập OTP, hỗ trợ gửi lại, đổi địa chỉ, hết hạn và quay về đăng nhập. Không cần link nhúng credential trong email.
- Đổi thường dùng Access standard và mật khẩu hiện tại. Đổi bắt buộc cấp Password Change Token một lần, TTL 300 giây, sau khi login xác thực đúng và cờ bắt đổi bật. Không cấp access hoặc refresh ở bước đó. Token chỉ dùng endpoint required-password-change. Kiểm quyền tại commit và hủy credential khi thay đổi trạng thái. Ba luồng đổi/reset thành công thu hồi mọi phiên kể cả caller và yêu cầu login lại. Chỉ bật cờ bắt đổi sau khi flow tương ứng đã triển khai. Trong bảo trì chỉ ngoại lệ bootstrap SYSTEM_ADMIN qua Web maintenance flow.

## Môi trường tích hợp HTTPS/WSS

Infra hiện chỉ có Docker Compose dev cho MySQL, Redis và MinIO. Chưa có cấu hình gateway/TLS hoặc Backend integration được xác nhận trong repo. Cổng 8080/5173 là mặc định dev được nhắc trong hướng dẫn, không phải base URL để phát hành client. Backend Lead xác nhận gateway, chứng chỉ, danh sách Origin, STOMP host và đường mạng thiết bị trước demo tích hợp.

| Cấu hình mẫu | Giá trị placeholder dành cho Backend Lead |
|---|---|
| UTH_API_BASE_URL | `https://integration.example.invalid` · Base origin, client nối `/api/v1/…` một lần. |
| UTH_WS_URL | `wss://integration.example.invalid/ws/v1/realtime` · URL transport đầy đủ. |
| UTH_STOMP_HOST | `<stomp-virtual-host>` · Giá trị header STOMP `host`, cấu hình theo Backend, tách khỏi giả định DNS. |
| Web Origin / TLS | `<verified-https-web-origin>`; HTTPS/WSS hostname phải khớp chứng chỉ, đầy đủ chuỗi tin cậy. Không dùng placeholder này để kết nối. |

| Client | Cách kết nối cần kiểm |
|---|---|
| Web | Trình duyệt tải HTTPS. API/auth đi cùng public origin, gateway chuyển tiếp REST và WSS, giữ Origin đúng và hỗ trợ WebSocket upgrade. Nếu dev dùng proxy cùng origin, chỉ cấu hình trong dev. |
| Android Emulator / iOS Simulator | Trỏ vào endpoint DNS integration truy cập được từ emulator/simulator. Kiểm xác thực TLS và STOMP như thiết bị thật; không giả định localhost của emulator là host Backend. |
| Android / iOS thiết bị thật | Trỏ vào cùng endpoint đã duyệt và chỉ dùng hostname/chứng chỉ mà thiết bị tin cậy. Xác nhận Wi-Fi, VPN hoặc mạng thử được cấp. Không tắt TLS validation trong release. Nếu dev cần CA riêng, Backend Lead hướng dẫn cài trust trong môi trường thử và tách khỏi bản release. |

**B4 vẫn NEED_DECISION.** Chưa xác nhận domain, chứng chỉ, gateway, STOMP virtual host và Origin cụ thể. Ca V04-23 chạy trên cả năm loại client khi các dữ liệu này được cung cấp.

## Quota email EDU và hướng dẫn người dùng

Giữ OTP và Reset Token mỗi loại 300 giây, cooldown gửi lại 60 giây, tối đa 5 lần nhập OTP sai tính chung trong cửa sổ challenge và không reset khi resend. **Đề xuất chờ Backend Lead duyệt:** cửa sổ 15 phút, tối đa 3 lượt gửi thực được chấp nhận trên một tài khoản trong cửa sổ, quota IP độc lập tài khoản áp dụng thêm với ngưỡng xác nhận theo NAT/mạng trường. Cơ chế đếm và thực thi dùng nguồn chung cho các instance. 202 với throttle theo account vẫn có JSON công khai đồng nhất; 429 theo quota IP có Retry-After khi biết mốc. Giá trị đề xuất chưa phải cấu hình production.

SMTP lỗi toàn kênh được phát hiện trước khi tiếp nhận trả 503 RECOVERY_UNAVAILABLE cho mọi email đúng định dạng. Nếu đã 202 rồi nhưng nhà cung cấp gửi lỗi, UI vẫn chỉ nói “đã tiếp nhận yêu cầu nếu tài khoản đủ điều kiện”. Theo dõi kết quả bất đồng bộ nội bộ với requestId, không ghi OTP/token/email đầy đủ. Chỉ gửi thông báo reset sau commit. Người dùng kiểm thư rác, kiểm lại email EDU đã xác minh, chờ cooldown rồi dùng Gửi lại; nếu vẫn không nhận hoặc mất mailbox thì liên hệ Admin. Admin kiểm tra danh tính theo quy trình được cấp quyền và audit. Không gửi mật khẩu rõ.

**NEED_DECISION:** quota theo IP, cửa sổ gửi và ngưỡng cảnh báo, dịch vụ gửi được phép, địa chỉ gửi cùng mail sink/mailbox kiểm thử do Backend Lead xác nhận qua kênh nội bộ. SMTP runtime: NOT TESTED.
