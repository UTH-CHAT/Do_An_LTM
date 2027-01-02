# Báo cáo kiểm thử Web – W3-WEB-07

## 1. Thông tin chung

- Dự án: UTH CHAT – Môn Lập trình mạng
- Người thực hiện: Nguyễn Công Minh
- Mã nhiệm vụ: W3-WEB-07
- Ngày kiểm thử ban đầu: 01/01/2027
- Ngày kiểm thử lại và cập nhật minh chứng theo review PR #125: 02/01/2027
- Nhánh web dùng để kiểm thử: `dev/web` (bản tải về trước khi kiểm thử)
- Backend: `dev/backend` trên môi trường local; đợt kiểm thử lại sử dụng bản cập nhật sau khi PR #121 được merge vào nhánh này.
- Phạm vi: đăng nhập, nhắn tin, lịch sử, trạng thái đọc, quản lý nhóm, gửi/tải tệp, F5, làm mới token, mất kết nối, lấy lại tin nhắn và đăng xuất.
- Trạng thái: Đã hoàn thành đợt kiểm thử ban đầu và kiểm tra lại OBS-01 theo yêu cầu review; chờ review lại.

## 2. Môi trường và dữ liệu kiểm thử

| Thành phần | Cấu hình |
|---|---|
| Hệ điều hành | Windows 11 |
| Trình duyệt | Google Chrome (cửa sổ thường và ẩn danh) |
| Frontend | Vite 6.4.6, http://localhost:5173 |
| Backend | Spring Boot, http://localhost:8080 |
| Cơ sở dữ liệu | MySQL 8.0 trên Docker Desktop, cổng host 3307 |
| Tài khoản | Sinh viên A, B, C (tài khoản mẫu) |
| Phòng thử nghiệm | Nhom Kiem Thu W3; Nhom Test W3-WEB-07; hội thoại A–B |
| Công cụ bổ trợ | Chrome DevTools, PowerShell |

Không đưa mật khẩu, access token hoặc refresh token vào báo cáo.

## 3. Bảng kết quả kiểm thử ngày 01/01/2027

| ID | Thao tác kiểm thử | Kết quả mong đợi | Kết quả thực tế | Trạng thái | Ảnh minh chứng |
|---|---|---|---|---|---|
| TC01 | Đăng nhập A với tài khoản hợp lệ | Vào được trang chat | Đăng nhập thành công | PASS | [TC01](evidence/TC01-Login-Success.png) |
| TC02 | Đăng nhập B với mật khẩu sai | Từ chối đăng nhập | Đăng nhập không thành công | PASS | [TC02](evidence/TC02-Login-Invalid-Password.png) |
| TC03 | A và B gửi tin trong cùng phòng | Tin xuất hiện realtime ở cả hai phía | Gửi/nhận hai chiều, không cần tải lại | PASS | [TC03](evidence/TC03-Realtime-Messaging.png) |
| TC04 | B mở hội thoại đã có tin cũ | Hiển thị lịch sử đã lưu | Hiển thị các tin đã gửi trong những lần thử trước | PASS | [TC04](evidence/TC04-Message-History.png) |
| TC05 | B ở phòng khác, A gửi hai tin; B mở nhóm | Hiện 2 tin chưa đọc; giảm số chưa đọc khi mở nhóm | Badge 2 xuất hiện; sau khi mở nhóm, số chưa đọc được cập nhật theo xác nhận khi thử | PASS | [Trước](evidence/TC05-Unread-Before.png), [Sau](evidence/TC05-Unread-After.png) |
| TC06 | A tạo nhóm với B và C | Nhóm được tạo và thành viên nhìn thấy nhóm | Nhóm Nhom Test W3-WEB-07 được tạo với 3 thành viên | PASS | [TC06](evidence/TC06-Create-Group.png) |
| TC07 | A thêm lại B sau khi B rời nhóm | B trở thành thành viên và thấy nhóm | B được thêm lại, nhóm trở về 3 thành viên theo xác nhận khi thử | PASS | [TC07](evidence/TC07-Add-Group-Member.png) |
| TC08 | B rời nhóm | B không còn thấy nhóm trong danh sách; số thành viên giảm | B rời nhóm, số thành viên giảm theo xác nhận khi thử | PASS | [TC08](evidence/TC08-Leave-Group.png) |
| TC09 | A gửi ảnh dưới 20 MB; B xem và tải | Nhận, xem trước và tải được ảnh | Gửi, xem và tải ảnh thành công theo xác nhận khi thử | PASS | [TC09](evidence/TC09-Upload-Download-Image.png) |
| TC10 | A gửi PDF dưới 50 MB; B tải và mở | B nhận và mở được PDF | Gửi, tải và mở PDF thành công theo xác nhận khi thử | PASS | [TC10](evidence/TC10-Upload-Download-PDF.png) |
| TC11 | Chọn ảnh vượt 20 MB | Từ chối ảnh quá lớn, thông báo lỗi, không gửi | Đạt các tiêu chí theo xác nhận khi thử | PASS | [TC11](evidence/TC11-Oversized-File.png) |
| TC12 | A gửi tin rồi tải lại trang ở cả hai phía | Duy trì phiên, nhóm, tin và tệp | Vẫn hiển thị nhóm, tin TC12, ảnh và PDF sau F5 | PASS | [TC12](evidence/TC12-Refresh-Persistence.png) |
| TC13 | Tải lại trang với phiên đang đăng nhập, theo dõi Network rồi gửi tin | Refresh thành công và tiếp tục nhắn tin | Request refresh trả 200, 87 ms; tin TC13 gửi thành công và được xem | PASS | [TC13](evidence/TC13-Refresh-Token.png) |
| TC14 | Dừng backend local để ngắt kết nối WebSocket | Có thông báo mất kết nối và phương án kết nối lại | Hai cửa sổ đều hiện “Không kết nối được tới máy chủ” và nút “Kết nối lại”; tin cũ vẫn hiển thị | PASS | [TC14](evidence/TC14-Connection-Lost.png) |
| TC15 | Khởi động lại backend; A kết nối lại và gửi 3 tin khi B chưa kết nối; cho B kết nối lại | B lấy đủ 3 tin đúng thứ tự, không lặp, không cần F5 | Nhận đủ 3 tin Reconnect 1–3 theo xác nhận khi thử; phía A có trạng thái Đã xem | PASS | [Trước](evidence/TC15-Before-Reconnect.png), [Sau](evidence/TC15-After-Reconnect.png) |
| TC16 | Đăng xuất B rồi thử truy cập /chat | Chuyển về trang đăng nhập nếu chưa xác thực | B được đưa về /login, A vẫn ở phòng chat | PASS | [TC16](evidence/TC16-Logout.png) |

Ghi chú: TC08 được thực hiện trước TC07 để thử thao tác thêm lại thành viên đã rời nhóm. Kết quả được tổng hợp từ lần chạy thủ công trên máy local, xác nhận của người kiểm thử và ảnh minh chứng; không phải kết quả bộ test tự động.

Ngày 02/01/2027, TC01 và TC02 được thực hiện lại để thay ảnh minh chứng, tránh hiển thị Gmail cá nhân và mật khẩu. Các ca còn lại giữ nguyên kết quả đợt 01/01/2027; không chạy lại toàn bộ 16 ca trên Backend mới.

## 4. Tổng hợp kết quả

| Chỉ số | Số lượng |
|---|---:|
| Ca kiểm thử trong danh sách | 16 |
| Ca PASS trong lần chạy cuối theo xác nhận | 16 |
| Ca FAIL trong danh sách | 0 |
| Ảnh minh chứng của 16 ca chính (TC01–TC16) | 18 |
| Ảnh minh chứng kiểm tra bổ sung OBS-01 | 2 |
| Tổng số ảnh minh chứng | 20 |
| Tỷ lệ PASS trong danh sách | 100% |

Tỷ lệ trên chỉ áp dụng cho 16 ca đã kiểm thử, không có nghĩa là toàn bộ website không còn lỗi.

## 5. Vấn đề quan sát bổ sung – kiểm thử lại theo review

### OBS-01 – API danh sách tệp trả HTTP 404 (đã xác nhận khắc phục)

**Quan sát ngày 01/01/2027:** Khi mở mục Tệp đã chia sẻ trong nhóm, request danh sách tệp `attachments?limit=100&conver...` trả HTTP 404. Các tệp đã gửi vẫn xuất hiện trong lịch sử chat. Quan sát này không tính vào 16 ca chính.

**Cập nhật ngày 02/01/2027:** Nhóm trưởng xác nhận API `GET /api/v1/attachments` đã được bổ sung trong [PR #121](https://github.com/UTH-CHAT/Do_An_LTM/pull/121), merge vào `dev/backend` (merge commit `03746de`). Đã cập nhật và chạy lại Backend trên môi trường local; giữ Frontend và cơ sở dữ liệu kiểm thử hiện có. Các kết quả dưới đây được ghi nhận từ Chrome DevTools trong đợt kiểm thử lại, không phải kết quả chạy lại toàn bộ bộ test.

**Các bước kiểm tra lại:**

1. Đăng nhập tài khoản Sinh viên A, mở nhóm Nhom Test W3-WEB-07 đã có ảnh và PDF.
2. Mở Thông tin nhóm → Tệp đã chia sẻ; trong DevTools > Network lọc `attachments`.
3. Ghi nhận phản hồi danh sách tệp và số lượng tệp hiển thị.
4. Gửi thêm một ảnh mới vào nhóm, mở lại Tệp đã chia sẻ và kiểm tra request upload, danh sách tệp, download phục vụ xem trước ảnh.

| Nội dung | Kết quả thực tế | Đánh giá |
|---|---|---|
| Danh sách tệp ở lần kiểm tra lại đầu tiên | HTTP 200, 71 ms; 1 ảnh và 1 file được liệt kê | PASS |
| Upload ảnh mới | HTTP 201, 92 ms | PASS |
| Danh sách tệp sau khi upload | HTTP 200, 28 ms; 2 ảnh và 1 file được liệt kê | PASS |
| Tải dữ liệu để xem trước ảnh mới | HTTP 200, 32 ms; ảnh mới hiển thị | PASS |
| Tải dữ liệu ảnh cũ | HTTP 404; ảnh cũ không hiển thị xem trước | FAIL – quan sát bổ sung |

**Kết luận OBS-01:** Lỗi HTTP 404 của API danh sách tệp không còn tái hiện trong đợt kiểm tra lại ngày 02/01/2027. API danh sách tệp hoạt động và ảnh mới được upload, lấy dữ liệu để xem trước thành công.

**Vấn đề còn tồn tại:** Một số request download của tệp cũ vẫn trả HTTP 404. Có khả năng liên quan đến đường dẫn hoặc dữ liệu lưu trữ tệp cục bộ sau khi cập nhật Backend, nhưng chưa xác minh nguyên nhân. Không kết luận toàn bộ chức năng tải tệp đã hết lỗi. Đợt này chưa kiểm tra lại việc tải PDF cũ hoặc tải ảnh mới xuống máy qua nút tải xuống.

**Minh chứng:**

- [OBS-01 – Kiểm tra lại danh sách tệp](evidence/OBS01-Shared-Files-Retest.png).
- [OBS-01 – Kiểm tra lại sau khi gửi ảnh mới](evidence/OBS01-New-Attachment-Retest.png).

Các quan sát kiểm thử bổ sung không tính vào tỷ lệ PASS của 16 ca ngày 01/01/2027.

## 6. Ghi chú về phạm vi và cách thử lại

- TC04 chỉ kiểm tra lịch sử hiện có, chưa kiểm tra phân trang với trên 50 tin.
- TC13 xác nhận refresh khi tải lại trang, chưa xác nhận làm mới token tự động khi để trang chạy liên tục đến lúc hết hạn.
- Lần đầu thử TC14/TC15 bằng Offline trong DevTools: request HTTP thất bại nhưng B vẫn nhận tin realtime, nên chưa dùng lần thử đó để kết luận PASS.
- Lần kiểm thử cuối dùng cách dừng rồi khởi động lại riêng backend local, giữ frontend và MySQL hoạt động để ngắt kết nối thực sự.
- TC15 đánh giá lấy lại tin khi kết nối lại ứng dụng (có thể bấm nút Kết nối lại), không chứng minh mọi trường hợp tự reconnect hoàn toàn không thao tác, hoặc việc sử dụng một endpoint đồng bộ cụ thể.
- Ảnh minh chứng nằm trong thư mục `evidence/` cạnh báo cáo. Khi nộp, kiểm tra lại tên đầy đủ và ảnh không chứa mật khẩu, token hoặc dữ liệu nhạy cảm.

## 7. Kết luận

Trong phạm vi 16 ca kiểm thử ngày 01/01/2027, kết quả được ghi nhận là 16/16 PASS trên môi trường local. Ngày 02/01/2027 đã thực hiện lại TC01 và TC02 để cập nhật ảnh minh chứng, đồng thời xác nhận lỗi 404 của API danh sách tệp (OBS-01) không còn tái hiện sau khi cập nhật Backend. Ảnh mới hiển thị thành công; lỗi download tệp cũ vẫn cần xác minh riêng.

Đề nghị nhóm trưởng review lại báo cáo và các minh chứng đã cập nhật trước khi đóng nhiệm vụ W3-WEB-07.
