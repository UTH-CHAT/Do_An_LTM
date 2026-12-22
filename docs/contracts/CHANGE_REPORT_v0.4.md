# Báo cáo cập nhật API Contract v0.4

Ngày 22/12/2026 · SRS v1.10 · Hợp đồng nháp gửi các Lead review. Nghiệm thu runtime chưa hoàn thành.

## Từ v0.3 sang v0.4

- OpenAPI thêm thời hạn tuyệt đối và scope phiên, ma trận lỗi, credential đổi mật khẩu bắt buộc, đường điều khiển bảo trì, trạng thái bảo trì công khai và hai API lịch sử/bù tin có mốc sau tuần 2.
- Single-flight dùng chung REST/STOMP và điều phối tab. Strict rotation giữ nguyên một refresh hiện hành. Mất phản hồi sau commit vẫn có thể cần đăng nhập lại. Grace period và retry idempotent được đánh giá riêng.
- SRS v1.10 giữ cấu trúc bản Word v1.9 và lịch sử phiên bản. Cập nhật FR-AUTH-05, email EDU và OTP, đổi bắt buộc, thu hồi phiên, offline, Web/Android/iOS, cơ chế bảo trì và phép đo reconnect. Giữ chỉ tiêu 10 giây và mức ưu tiên hiện hành, chờ PM xác nhận mốc đo readiness trước AT.
- Realtime giữ protocolVersion 1.0. Seq dạng string được bật sau tuần 2 qua profile cursor-v1 xác nhận hai phía. Client legacy nhận payload cũ. Client v0.4 dung nạp trường mở rộng trong payload outbound, inbound vẫn chặt.
- Module file, gọi, Workspace và Admin có quy tắc tích hợp, tiêu chí nghiệm thu và mốc theo SRS trong [MODULE_PROFILES](MODULE_PROFILES.md). Chưa phát hành endpoint vận hành chi tiết cho từng module.

## Đối chiếu đủ 36 mục

**Ký hiệu tài liệu:** O [OpenAPI](openapi.yaml), R [Realtime](realtime-protocol.md), H [README](README.md), J [Envelope/payload](asyncapi-envelope.schema.json), M [Module Profiles](MODULE_PROFILES.md), T [TEST_CASES](TEST_CASES.md), S SRS v1.10 (Word nội bộ), U Use Case (tài liệu nội bộ), AR [Architecture](../ai-context/SYSTEM_ARCHITECTURE.md). W/A/I = Web/Android/iOS. BE = Backend. Các V04 dưới đây vẫn là ca runtime NOT TESTED. DEFERRED_WITH_PLAN có nghĩa là phạm vi đã có quy tắc và mốc, còn chi tiết triển khai theo phase.

| Mục | Trạng thái | Quy tắc và tài liệu | Ảnh hưởng W/A/I/BE | Test, mốc và rủi ro |
|---|---|---|---|---|
| A1 | RESOLVED_IN_CONTRACT | Cursor lịch sử/sync và thứ tự seq, O/R/J/M. | W/A/I merge và dedup; BE cung cấp snapshot có kiểm quyền. | V04-16–17 sau tuần 2. Demo tuần 2 vẫn có thể bỏ lỡ inbound. |
| A2 | RESOLVED_IN_CONTRACT | Phiên maintenance Web SYSTEM_ADMIN, trạng thái công khai, 503 retry và audit, O/H/S/U. | W có đường thoát, A/I/W giữ Pending, BE kiểm quyền và ghi audit. | V04-01–02 tuần 2. Cần môi trường kiểm bootstrap lúc JWT hết hạn. |
| A3 | RESOLVED_IN_CONTRACT | sessionExpiresAt bất biến, O/H. | W/A/I quản lý hạn thật, BE cấp deadline tuyệt đối. | V04-08 tuần 2, cần thử lệch đồng hồ. |
| A4 | RESOLVED_IN_CONTRACT | Strict rotation và single-flight, xử lý lỗi tạm thời, H/O/R. | W điều phối tab, A/I lưu an toàn, BE một credential hiện hành. | V04-03/05, tuần 2. Lost response vẫn có thể buộc login lại. |
| A5 | RESOLVED_IN_CONTRACT | Ưu tiên Origin, cookie phiên và lỗi trộn kênh, H/O. | W/A/I tạo request đúng kênh; BE kiểm chỉ cookie phiên Web. | V04-07 tuần 2, proxy thực chưa thử. |
| A6 | RESOLVED_IN_CONTRACT | Wire ID chuỗi, decimal string từ DB, O/R/J. | W/A/I tránh mất chính xác, BE serialize. | V04-10 tuần 2, kiểm data lớn. |
| A7 | RESOLVED_IN_CONTRACT | Inbound chặt, outbound payload additive, cursor opt-in, R/J. | W/A/I decoder tolerant mới, BE giữ payload legacy. | V04-15 trước rollout cursor. Decoder cũ strict cần tương thích. |
| B1 | RESOLVED_IN_CONTRACT | Header mã STOMP và phân biệt close không rõ nguyên nhân, R/H. | W/A/I không refresh mù; BE trả mã khi còn transport. | V04-03–04/09, tuần 2. Frame ERROR có thể mất. |
| B2 | RESOLVED_IN_CONTRACT | Đợt mới khi mạng/foreground/maintenance hồi phục, R. | W/A/I gom tín hiệu, BE giảm kết nối dồn. | V04-09 tuần 2, cần platform callbacks thật. |
| B3 | DEFERRED_WITH_PLAN | Spike thư viện v12.stomp, H/R. | A/I đo lifecycle, W/BE giữ protocol chung. | V04-09/23 tuần 2. Chờ build thiết bị. |
| B4 | NEED_DECISION | HTTPS/WSS test và trust cho emulator/máy thật, H. | W proxy dev, A/I thiết bị, BE cấp domain/virtual host. | V04-23 tuần 2, năm loại client. Chưa có URL/chứng chỉ/Gateway xác nhận; dùng placeholder cấu hình. |
| B5 | RESOLVED_IN_CONTRACT | Password Change Token và endpoint riêng, O/H/S/U. | W/A/I có bước đổi thật, BE giới hạn credential. | V04-14 sau tuần 2. Giữ cờ tắt tới khi thực hiện được. |
| B6 | RESOLVED_IN_CONTRACT | Thu hồi mọi phiên kể cả caller sau đổi/reset, O/H/S. | W/A/I login lại, BE thu hồi và ngừng fanout. | V04-13–14 trước recovery, cần race liên instance. |
| B7 | RESOLVED_IN_CONTRACT | Role thường hoạt động trên mobile; Admin thuần hướng Web, H. | W có Admin; A/I route phù hợp; BE quyết quyền. | V04-11/23 tuần 2. Cần UI cho role kép. |
| B8 | DEFERRED_WITH_PLAN | Fanout multi-device sau cursor, R/M. | W/A/I đồng bộ cùng account, BE fanout có quyền. | V04-17, trước nghiệm thu chat. Tuần 2 dùng hai tài khoản. |
| B9 | RESOLVED_IN_CONTRACT | Không Ghi nhớ chỉ lưu tiến trình native hoặc cookie phiên Web, H/O. | A/I process death có thể mất phiên; W dùng session cookie; BE giữ hạn tuyệt đối. | V04-08 tuần 2. Hành vi trình duyệt cần kiểm riêng. |
| B10 | RESOLVED_IN_CONTRACT | 4.000 code point và 32 KiB JSON UTF-8, R/J. | W/A/I có kiểm tra UX, BE kiểm chặn thực. | V04-10 tuần 2. Escape ảnh hưởng số byte. |
| C1 | RESOLVED_IN_CONTRACT | Xóa câu recovery khỏi đổi mật khẩu thường, O. | W/A/I/BE phân biệt access và các token đổi/reset. | V04-14 sau tuần 2. |
| C2 | RESOLVED_IN_CONTRACT | Bổ sung test cross-platform và process death, T. | W race tab, A/I đổi mạng, BE fixture lỗi. | V04-03–09/23 tuần 2, chưa chạy môi trường tích hợp. |
| C3 | RESOLVED_IN_CONTRACT | Định danh fixture 101/103, H/T. | W/A/I dùng cùng seed; BE chuẩn bị membership. | RT-03/XP-02 tuần 2, seed runtime còn thiếu. |
| C4 | RESOLVED_IN_CONTRACT | Ghi đúng hai thư mục thật, không giả định source hợp nhất, H/AR. | A/I chia repo structure hiện có; W/BE adapter ngữ nghĩa chung. | V04-23 tuần 2. Chia sẻ code chờ hai Lead. |
| N01 | RESOLVED_IN_CONTRACT | Bảng quyết định auth và lỗi tạm thời, O/H/R. | W/A/I không logout do mạng; BE cung cấp mã có căn cứ. | V04-03–04/11 tuần 2; proxy có thể trả body khác schema. |
| N02 | NEED_DECISION | Giữ 10 giây, tách T0/Td/Tr/Ta/Tp và đề xuất readiness, R/S/T. | W/A/I/BE thống nhất phép đo và ngân sách. | V04-09/24 trước AT; PM và các Lead cần duyệt mốc, báo riêng tổng gián đoạn. |
| N03 | RESOLVED_IN_CONTRACT | Generation fence, serialize logout, báo offline local, O/H. | W tránh Set-Cookie muộn hồi sinh giao diện; A/I dừng refresh; BE tuần tự sid. | V04-06 tuần 2, cần thử race phiên thật. |
| N04 | RESOLVED_IN_CONTRACT | Retry-After và tín hiệu maintenance status, O/H/R/J. | W/A/I giữ queue/backoff, BE trả hint phù hợp. | V04-02/04 tuần 2. Không biết thời điểm hết maintenance có thể thiếu hint. |
| N05 | RESOLVED_IN_CONTRACT | Role thường đủ điều kiện, email verify, commit recheck và Admin fallback, O/H/S/U. | W/A/I OTP, BE kiểm khóa và cùng credential scope. | V04-12–14 sau tuần 2. V04-25 kiểm 202/503 và quota. Giữ 300/300/60 giây, giá trị cửa sổ/quota chỉ là đề xuất. |
| N06 | DEFERRED_WITH_PLAN | Downgrade/lock/disable và ACL liên instance, M/AR. | W Admin đổi role, A/I mất quyền đúng lúc, BE thu hồi và audit. | V04-11/22 trước quản trị. Chưa có Admin endpoint chi tiết. |
| N07 | RESOLVED_IN_CONTRACT | Queue bền theo account/conversation, retry UUID giữ nguyên, H/R/S. | W reload, A/I process death, BE ACK và chặn quyền cũ. | V04-18 trước nghiệm thu Hybrid. Kiểm chính sách storage thực. |
| N08 | DEFERRED_WITH_PLAN | History/cursor đã định nghĩa O; receipt/unread theo M/R. | W/A/I marker tăng, BE nguồn unread và quyền. | V04-17 trước nghiệm thu chat. Chốt wire shape receipt nhóm. |
| N09 | DEFERRED_WITH_PLAN | Upload session, kiểm quyền, retry và cleanup, M. | W/A/I tiến độ/hủy; BE chống trùng và quản lý cổng tải. | V04-19 trước FR-FILE. Chốt resume và TTL. |
| N10 | DEFERRED_WITH_PLAN | Call state, callId, terminal và timeout, M. | W/A/I mic/camera và UI, BE signaling và BUSY. | V04-20 trước call 1-1. Background ngoài baseline. |
| N11 | DEFERRED_WITH_PLAN | Owner, task version, UTC, thu hồi tư cách, M. | W/A/I cập nhật nhất quán, BE phân quyền task và chống đua. | V04-21 trước Workspace. Chốt schemas chi tiết. |
| N12 | DEFERRED_WITH_PLAN | RBAC admin, audit, health, backup/restore; maintenance wire đã có, O/M. | W Admin vận hành, A/I nhận status, BE kiểm thao tác nhạy cảm. | V04-01–02/22, maintenance tuần 2 và phần còn lại mốc Admin. |
| N13 | DEFERRED_WITH_PLAN | Failover và P2P reauthorize, ACK riêng, M/R/S. | W/A/I không nhầm P2P đã lên server, BE đồng bộ session/idempotency. | V04-16/18/22 trước AT-05/06. Cần hai instance và DB thật. |
| N14 | RESOLVED_IN_CONTRACT | Phân profile và kiểm tra schema/outbound, O/R/J. | W/A/I kiểm decoder, BE chọn profile. | V04-10/15; kiểm tĩnh không thay SDK/runtime. |
| N15 | RESOLVED_IN_CONTRACT | Bảng UX và giới hạn mock, H/T. | W/A/I dùng lỗi thân thiện, BE hỗ trợ requestId và dữ liệu an toàn. | V04-03–04/18/23. UI runtime chưa kiểm qua API. |

## Vòng duyệt và khả năng tương thích

- **Leader review:** có thể gửi bản draft cùng bảng trên. PM xác nhận mốc đo readiness, chính sách hỗ trợ Admin, quota/cửa sổ mail và vai trò vận hành. Backend Lead cấp URL/chứng chỉ và fixture. Mobile Lead xác nhận build/source sharing. Các module chưa có endpoint wire cần review trước code module.
- **Tương thích:** login/refresh thêm hai trường bắt buộc, thêm mã lỗi, variant 403 password change mới và scope maintenance. Cập nhật decoder/generated SDK và xử lý 403 trước rollout. Cursor endpoint và profile là bổ sung sau tuần 2; không gửi seq cho client chưa xác nhận. Thu hồi và quyền luôn do server kiểm tra.
- **Giới hạn:** chưa có runtime Backend, MySQL, SMTP, WSS, thiết bị, hai instance failover. Chưa có bằng chứng cho mục tiêu 10 giây. Mất response strict rotation vẫn là rủi ro. Bản Word v1.9 và báo cáo review cũ được giữ làm lịch sử.

## Tệp thay đổi

- Cập nhật `openapi.yaml`, `README.md`, `realtime-protocol.md`, `TEST_CASES.md`, `asyncapi-envelope.schema.json`, `payloads/message.schema.json`, `payloads/acknowledgement.schema.json`, `payloads/error.schema.json`.
- Tạo `MODULE_PROFILES.md`, báo cáo này và `docs/SRS_UTH_CHAT_v1.10.docx`.
- Cập nhật `docs/uth-chat-use-cases/README.md`, `docs/ai-context/SYSTEM_ARCHITECTURE.md` và `docs/ai-context/DECISIONS.md`. SRS và AI Context có thể là tệp local theo cấu hình ignore của repo.

## Kết quả kiểm tra thực thi

| Kiểm tra | Kết quả |
|---|---|
| Parse và lint OpenAPI 3.1 | Redocly CLI 2.97.0 preset minimal qua, không cảnh báo. 13 paths. |
| Tham chiếu | Kiểm 216 JSON Pointer OpenAPI nội bộ. Ajv đã resolve các ref của bốn schema realtime khi biên dịch và chạy ví dụ/profile. |
| JSON Schema Draft 2020-12 | Ajv 8.20.0 với format assertion. 4 schema realtime, 41 ví dụ REST, 9 ví dụ realtime và 25 kiểm tra bổ sung qua. Các kiểm tra gồm ID BIGINT string, timestamp UTC, enum, required, nullable, Unicode, byte UTF-8, outbound additive, cursor profile, credential variant và lỗi maintenance. |
| Phạm vi | 36 mã review có mặt đúng một lần. 89 ca runtime giữ NOT TESTED. |
| Word | Gói DOCX giữ đủ 11 phần của v1.9, XML/relationship parse được và có nội dung v1.10. Thử mở Word read-only qua COM bị chặn do môi trường không có logon session. Hiển thị trong Word chưa xác minh. |
| Git | git diff --check qua cho tracked changes hiện có. Các tệp source của lượt trước vẫn ở working tree. |

Đã ghi trạng thái triển khai và kiểm tra trong CURRENT_STATE, TASK_TRACKER, CHANGELOG, AGENT_LOG, HANDOFF và TEST_STATUS của AI Context cục bộ.

## Điểm hoàn thiện trước review

- B4: bảng cấu hình REST/WSS/STOMP/TLS cho Web, Android Emulator, Android thiết bị thật, iOS Simulator và iOS thiết bị thật. Infra hiện chỉ dựng dịch vụ phụ trợ. URL, TLS và Gateway vẫn cần Backend Lead xác nhận.
- N02: giữ 10 giây, đo T0/Td/Tr/Ta/Tp và cả tổng gián đoạn. PM và các Lead quyết định mốc readiness và xử lý silent drop trước AT.
- SMTP: giữ OTP/Reset 300 giây, cooldown 60 giây, ngân sách 5 lần sai. Đề xuất cửa sổ 15 phút và tối đa 3 lượt gửi account, quota IP cần duyệt. Nêu rõ lỗi toàn kênh, 202 vắng thư, gửi lại và hỗ trợ Admin. SMTP chưa thử.
- A4: giữ strict rotation và single-flight. Mất response sau commit vẫn có thể yêu cầu đăng nhập lại và chưa xác minh runtime.
- Tuần 2: phân rõ auth/profile/role và STOMP, trạng thái/thoát bảo trì đã có wire. Quản lý account, tạo nhóm và Workspace còn cần PM/Backend Lead xác nhận route/DTO và thứ tự tích hợp. Có hợp đồng nghiệp vụ tối thiểu trong MODULE_PROFILES, giữ mức M.
- SRS: cập nhật Word local v1.10, ghi mục 11 “chốt SRS v1.9” là mốc lịch sử tuần 1, giữ 15 thành viên, 8 tuần và MoSCoW. Word vẫn được ignore theo quy định. **PM gửi riêng tệp `docs/SRS_UTH_CHAT_v1.10.docx` qua kênh nội bộ mà các Lead được cấp quyền truy cập**, cùng URL PR, trước khi yêu cầu họ xác nhận SRS. Không có file Word hoặc link chia sẻ công khai trong PR. Kiểm tra package đọc được, hiển thị Word chưa được xác minh.
