# Báo cáo kiểm thử Web – W3-WEB-07

## 1. Thông tin chung

- Dự án: UTH CHAT – Môn Lập trình mạng
- Người thực hiện: Nguyễn Công Minh
- Mã nhiệm vụ: W3-WEB-07
- Ngày kiểm thử: 01/01/2027
- Nhánh web dùng để kiểm thử: `dev/web` (bản tải về trước khi kiểm thử)
- Backend: `dev/backend` trên môi trường local
- Phạm vi: đăng nhập, nhắn tin, lịch sử, trạng thái đọc, quản lý nhóm, gửi/tải tệp, F5, làm mới token, mất kết nối, lấy lại tin nhắn và đăng xuất.
- Trạng thái: Đã chạy các ca kiểm thử theo danh sách bên dưới; chờ review.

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

## 3. Bảng kết quả kiểm thử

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

## 4. Tổng hợp kết quả

| Chỉ số | Số lượng |
|---|---:|
| Ca kiểm thử trong danh sách | 16 |
| Ca PASS trong lần chạy cuối theo xác nhận | 16 |
| Ca FAIL trong danh sách | 0 |
| Ảnh minh chứng | 18 |
| Tỷ lệ PASS trong danh sách | 100% |

Tỷ lệ trên chỉ áp dụng cho 16 ca đã kiểm thử, không có nghĩa là toàn bộ website không còn lỗi.

## 5. Vấn đề quan sát bổ sung – cần review

### OBS-01 – Request danh sách tệp trả HTTP 404

- Trong quá trình kiểm thử TC13, khi giao diện đang mở nhóm và bảng Thông tin nhóm, Chrome DevTools > Network hiển thị request `attachments?limit=100&conver...` trả HTTP 404.
- Điều kiện để thử tái hiện:
  1. Đăng nhập bằng tài khoản mẫu, mở nhóm Nhom Test W3-WEB-07 đã có ảnh và PDF.
  2. Mở Thông tin nhóm, thử mở mục Tệp đã chia sẻ.
  3. Mở DevTools > Network, lọc `attachments`, quan sát request danh sách tệp và mã phản hồi.
- Mong đợi khi endpoint danh sách được hỗ trợ: trả dữ liệu danh sách tệp hoặc danh sách rỗng hợp lệ.
- Quan sát thực tế: một request HTTP 404 trong Network; các tệp đã gửi vẫn xuất hiện trong lịch sử chat.
- Trạng thái: cần tái hiện và kiểm tra lại URL đầy đủ, hợp đồng API và tác động đến giao diện. Chưa đủ bằng chứng kết luận nguyên nhân hoặc xác định đây là lỗi nghiệp vụ backend/frontend.
- Không thay đổi mã nguồn, không sửa điều kiện kiểm thử để che lỗi. Quan sát bổ sung chưa được tính vào 16 ca chính.

## 6. Ghi chú về phạm vi và cách thử lại

- TC04 chỉ kiểm tra lịch sử hiện có, chưa kiểm tra phân trang với trên 50 tin.
- TC13 xác nhận refresh khi tải lại trang, chưa xác nhận làm mới token tự động khi để trang chạy liên tục đến lúc hết hạn.
- Lần đầu thử TC14/TC15 bằng Offline trong DevTools: request HTTP thất bại nhưng B vẫn nhận tin realtime, nên chưa dùng lần thử đó để kết luận PASS.
- Lần kiểm thử cuối dùng cách dừng rồi khởi động lại riêng backend local, giữ frontend và MySQL hoạt động để ngắt kết nối thực sự.
- TC15 đánh giá lấy lại tin khi kết nối lại ứng dụng (có thể bấm nút Kết nối lại), không chứng minh mọi trường hợp tự reconnect hoàn toàn không thao tác, hoặc việc sử dụng một endpoint đồng bộ cụ thể.
- Ảnh minh chứng nằm trong thư mục `evidence/` cạnh báo cáo. Khi nộp, kiểm tra lại tên đầy đủ và ảnh không chứa mật khẩu, token hoặc dữ liệu nhạy cảm.

## 7. Kết luận

Các chức năng chính trong danh sách 16 ca kiểm thử được báo cáo đạt yêu cầu trong lần chạy cuối ở môi trường local. Đề nghị nhóm trưởng review báo cáo và kiểm tra quan sát bổ sung OBS-01 trước khi đóng nhiệm vụ W3-WEB-07.
