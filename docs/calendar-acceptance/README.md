# Nghiệm thu Frontend Lịch và Sự kiện

FR-CAL-01 · SRS v1.10 · Web UTH CHAT · 22/12/2026

## Phạm vi đã triển khai

- Lịch tháng bắt đầu từ thứ Hai, chuyển tháng, quay về hôm nay, tạo từ ô ngày, lọc Cá nhân/Nhóm và nhóm sự kiện sắp tới theo ngày.
- Form dùng chung cho tạo và chỉnh sửa. Hỗ trợ nhắc nhở cá nhân, nhắc nhở nhóm và họp trực tuyến nhóm. Thời gian nhập theo múi giờ trình duyệt và lưu dưới dạng ISO UTC. Nhắc lịch có các mốc 5, 15, 30 và 60 phút.
- Popup chi tiết dùng chung. Người tạo được sửa/hủy khi trạng thái cho phép. Họp chưa mở chỉ cho người tổ chức bắt đầu khi đến giờ. Họp đang diễn ra mở sảnh chờ hiện có, với mic và camera tắt ban đầu. Nhắc nhở dùng hạn đến, giữ nguyên nghiệp vụ Workspace Task List.
- Lịch, thẻ trong Chat và danh sách Họp nhóm đọc chung dữ liệu fixture theo ID sự kiện. Phòng họp chỉ được gắn cho loại họp trực tuyến và giữ ID qua các lần chỉnh sửa. Thẻ Chat phản ánh lời mời, sửa nội dung/thời gian, hủy và trạng thái nhắc tại chỗ, với một thẻ hiện hành cho mỗi sự kiện.
- Fixture chỉ bật trong Vite development, lưu dưới khóa riêng trong trình duyệt. Nhắc lịch mô phỏng chỉ chạy khi workspace đang mở. Khi tạo hoặc sửa thất bại, form giữ nguyên dữ liệu. Bản production hiển thị trạng thái chưa kết nối dịch vụ Lịch.

## Tệp và thành phần dùng lại

| Thay đổi | Tệp |
| --- | --- |
| Màn Lịch, form, modal chi tiết, thẻ Chat và CSS phạm vi Lịch | [CalendarPanel.tsx](../../web/src/components/calendar/CalendarPanel.tsx), [EventEditor.tsx](../../web/src/components/calendar/EventEditor.tsx), [EventDetails.tsx](../../web/src/components/calendar/EventDetails.tsx), [calendar.css](../../web/src/components/calendar/calendar.css) |
| Dữ liệu mô phỏng, quy tắc hiển thị và ánh xạ phòng | [calendarFixture.ts](../../web/src/data/calendarFixture.ts) |
| Điểm tích hợp trong workspace và dòng tin nhắn | [ChatWorkspace.tsx](../../web/src/components/ChatWorkspace.tsx), [ChatPanel.tsx](../../web/src/components/ChatPanel.tsx) |
| Danh sách phòng liên kết, sảnh chờ, phòng và thời điểm kết thúc | [MeetingsPanel.tsx](../../web/src/components/meetings/MeetingsPanel.tsx), [MeetingLobbyDialog.tsx](../../web/src/components/meetings/MeetingLobbyDialog.tsx), [MeetingRoomModal.tsx](../../web/src/components/meetings/MeetingRoomModal.tsx), [meetings.ts](../../web/src/data/meetings.ts) |

Dùng lại Dialog của Radix, Lucide, biến màu và typography hiện tại, dữ liệu thành viên nhóm, toast của workspace và luồng sảnh chờ/phòng họp. Các thay đổi đang có ở sidebar, logo, font, quản lý nhóm và điều hướng được giữ trong working tree.

## Ảnh chụp từ Chrome headless

| Thiết kế | Ảnh thực tế |
| --- | --- |
| Trang Lịch | [01](01-trang-lich.png) |
| Tạo sự kiện | [02](02-tao-su-kien.png) |
| Chi tiết họp trực tuyến | [03](03-chi-tiet-hop.png) |
| Chi tiết nhắc nhở | [04](04-chi-tiet-nhac-nho.png) |
| Thẻ sự kiện trong Chat | [05](05-the-su-kien-trong-chat.png) |

Ảnh bổ sung gồm [Dark Mode ở 390 px](06-tao-su-kien-dark-mobile.png), [thành viên chờ người tổ chức](07-thanh-vien-cho-nguoi-to-chuc.png), [cuộc họp đã kết thúc](08-cuoc-hop-da-ket-thuc.png), [người tổ chức đến giờ mở phòng](09-nguoi-to-chuc-bat-dau-hop.png) [cuộc họp đang diễn ra](10-cuoc-hop-dang-dien-ra.png) và [sự kiện đã hủy](11-su-kien-da-huy.png). Ảnh dùng nhóm sẵn có trong fixture, màu và typography hiện hành của UTH CHAT.

## Kết quả kiểm tra

- Lint và type-check đạt. Lệnh build thành công với cảnh báo chung của Tailwind về một utility timing và Vite về kích thước bundle.
- Chrome headless đạt 29 kiểm tra với fixture. Đã kiểm tra chuyển tháng, hôm nay, ngày điền sẵn, lọc cả hai khu vực, tạo ba biến thể, sửa và hủy, lỗi ghi cục bộ và thử lại, kiểm tra hiển thị theo người được mời, chặn thao tác trước khi mở hoặc sau khi kết thúc, mở cùng mã phòng từ ba phân hệ, mic tắt mặc định, giới hạn modal ở viewport 390 px và điều kiện bỏ qua nhắc trùng. [Kết quả từng ca Chrome](browser-checks.txt).
- Web hiện chưa có script unit test. Kiểm tra ghi thất bại mô phỏng lỗi lưu dữ liệu cục bộ. Runtime HTTP/STOMP, push, xác thực URL trực tiếp theo tài khoản thật, phân quyền Backend, đồng bộ đa thiết bị, điều phối phiên bản đồng thời và WebRTC thực tế cho sự kiện đều **NOT TESTED**.

## Năng lực tích hợp cần Backend Lead review

| Luồng | Hợp đồng cần thống nhất |
| --- | --- |
| Đọc lịch / chi tiết | Trả dữ liệu theo khoảng thời gian, phân trang nếu cần, ID ổn định, phạm vi và loại tách riêng, hạn hoặc bắt đầu/kết thúc UTC, định danh nhóm, người được mời, trạng thái và quyền theo người gọi. Kiểm quyền ở truy vấn lẫn đọc chi tiết. |
| Tạo / cập nhật / hủy | Chấp nhận mã thao tác để xử lý retry, có phiên bản để phát hiện cập nhật xung đột. Cập nhật cùng sự kiện và phòng liên kết, đồng bộ người được mời và tác vụ nhắc. Trả lỗi có thể xử lý cho quyền, thời gian, xung đột và trạng thái thay đổi. |
| Nhắc lịch và realtime | Dùng kênh realtime chung với ID thông báo ổn định để chống trùng. Chỉ phát đến người có quyền, kể cả khi đổi danh sách mời, reconnect hoặc tải lịch sử và khi một thành viên rời nhóm. Cần cơ chế đọc bù, đồng bộ đã xem và Android push theo SRS. |
| Họp trực tuyến | Backend cấp một ID phòng cho mỗi sự kiện, quản lý trạng thái và quyền bắt đầu/tham gia. Dùng ID này ở cả ba phân hệ. Chỉ cấp thông tin tham gia sau khi kiểm tra người gọi và phòng. |

PM và Backend Lead cần chốt ai được tạo hoặc quản lý sự kiện nhóm, hành vi sửa danh sách mời, quyền với phòng đang diễn ra, thời điểm được mở phòng, tùy chọn nhắc 1 ngày, và chính sách đã xem/push. Fixture hiện cho thành viên nhóm tạo sự kiện, để người tổ chức quản lý, khóa phạm vi/loại/nhóm khi sửa và giữ hủy ngoài trạng thái họp đang diễn ra. Chưa có luồng Backend thực tế trong phần này. SRS và API Contract chính thức giữ nguyên.
