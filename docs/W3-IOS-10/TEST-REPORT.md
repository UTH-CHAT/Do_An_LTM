# Báo cáo kiểm thử iOS – W3-IOS-10

## 1. Thông tin chung

- Dự án: UTH CHAT – `UTH-CHAT/Do_An_LTM`.
- Người thực hiện: Nguyễn Văn Trường (`NguyenVanTruong06`).
- Mã nhiệm vụ: `W3-IOS-10`.
- Ngày kiểm thử: 02/01/2027 (giờ Việt Nam).
- Nhánh kiểm thử: `feat/W3-IOS-10-ios-test-report`, từ `dev/mobile` tại `71f7eb1`.
- Backend: `dev/backend` tại `03746de`.
- Phạm vi: đăng nhập, nhắn tin, lịch sử/nháp, tạo nhóm, chat 1–1, gửi ảnh/tệp, mất mạng/đồng bộ lại, mở lại app, đăng xuất.
- Trạng thái: Đã chạy toàn bộ 15 ca trên iPhone thật qua Expo Go; chờ review.

## 2. Môi trường và dữ liệu kiểm thử

| Thành phần | Cấu hình |
|---|---|
| Thiết bị thật | iPhone 12, iOS 27 (theo người kiểm thử cung cấp) |
| Ứng dụng | Expo Go `58.0.9`, Supported SDK `58.0.0` ([ảnh phiên bản](evidence/Env-Expo-Go-Version.jpg)) |
| Máy hỗ trợ | Linux; Node v22.24.0 |
| Frontend | Metro + Expo Go tunnel (không ghi địa chỉ tunnel vào báo cáo) |
| Backend | Spring Boot, JDK 21 portable, profile `dev`, cổng local `8080` |
| Cơ sở dữ liệu | MySQL 8.0.44 portable trên RAM; dữ liệu mẫu Flyway |
| Tài khoản mẫu | A: `0000000001`; B: `0000000002`; C: `0000000003`; E (bị khóa): `0000000005` |
| Hội thoại | `Phòng 101` (A–B), `Nhóm 103` (A–B–C), nhóm mới `IOS10_nhap` (`Phòng 104`) |
| Tệp thử nghiệm | `IOS10-sample.pdf` (`604 B`), `IOS10-sample.docx` (`966 B`), `IOS10-sample.xlsx` (`1.6 KB`, hiển thị `2 KB`), `IOS10-invalid.txt` (`51 B`), `IOS10-oversized-51MB.pdf` (`51 MiB` / `53,5 MB` hệ thập phân iOS) |

Không đưa mật khẩu, access/refresh token, địa chỉ tunnel, ảnh QR dev hoặc thông tin cá nhân ngoài phạm vi vào báo cáo/evidence.

## 3. Bảng kết quả từng ca

Quy ước: `PASS` = đạt đủ kết quả mong đợi theo ảnh thật; `PARTIAL` = đạt các bước chính nhưng thiếu bằng chứng cho một bước con; `FAIL` = quan sát lỗi chức năng; `BLOCKED` / `NOT RUN` = chưa thực hiện được.

| ID | Thao tác kiểm thử | Kết quả mong đợi | Kết quả thực tế | Trạng thái | Minh chứng |
|---|---|---|---|---|---|
| TC01 | Nhập tài khoản B (`0000000002`) với mật khẩu sai. | Từ chối đăng nhập, thông báo dễ hiểu, không văng app. | Hiển thị khung lỗi `Thông tin đăng nhập không hợp lệ.`, app ổn định, không vào được hội thoại. | PASS | [TC01](evidence/TC01-Login-Invalid-Password.png) |
| TC02 | Đăng nhập tài khoản bị khóa `0000000005` bằng mật khẩu mẫu đúng. | Từ chối đăng nhập; không vào được hội thoại. | Từ chối đăng nhập với thông báo chung `Thông tin đăng nhập không hợp lệ.` (đúng thiết kế chống dò tài khoản trong `AuthService.java`), không vào được hội thoại. | PASS | [TC02](evidence/TC02-Login-Locked.png) |
| TC03 | Đăng nhập B (`0000000002`), bật `Ghi nhớ đăng nhập`. | Vào danh sách hội thoại, có `Phòng 101` và `Nhóm 103`. | Vào màn `Hội thoại` hiển thị `Sinh viên B (0000000002)`, có đủ `Phòng 101 (Sinh viên A)` và `Nhóm 103 (A-B-C)`. | PASS | [TC03](evidence/TC03-Login-Success.png) |
| TC04 | B mở `Phòng 101`; B và A gửi tiếng Việt/emoji hai chiều qua STOMP thật; A gửi biên nhận `READ`. | Nhận realtime không tải lại; hiển thị trạng thái `Đã gửi`/`Đã xem`. | B gửi `Chào A, kiểm thử tiếng việt 😪` (`08:39`) chuyển sang `Đã xem` sau khi A gửi `RECEIPT_UPDATE`; nhận realtime tin A `Chào B! A đã nhận tin nhắn tiếng Việt có dấu 🎉✅` (`08:40`). | PASS | [TC04](evidence/TC04-Realtime-Receipts.jpg) |
| TC05 | Xem lịch sử `Phòng 101`; gõ nháp `IOS10_Nhap`, chuyển sang `Nhóm 103` rồi quay lại `Phòng 101`. | Tin cũ hiển thị; nháp giữ đúng từng phòng, không tự gửi. | `Phòng 101` hiển thị đủ lịch sử; gõ nháp `IOS10_Nhap` → sang `Nhóm 103` ô nhập trống → quay lại `Phòng 101` vẫn còn nguyên `IOS10_Nhap`. | PASS | [TC05a](evidence/TC05a-Draft-In-Room101.jpg), [TC05b](evidence/TC05b-Switch-To-Group103.png), [TC05c](evidence/TC05c-Return-Room101-Draft-Kept.png) |
| TC06 | Tìm A (`0000000001`) và C (`0000000003`), chọn nhiều thành viên, đặt tên nhóm và gửi tin. | Nhóm tạo đúng thành viên/tên; gửi tin được trong nhóm mới. | Tạo nhóm `IOS10_nhap` (`Phòng 104 · Nhóm · 3 thành viên` gồm A, B, C) và gửi tin `chào mừng đến với IOS10` (`08:43 Đã gửi`). | PASS | [TC06a](evidence/TC06a-Create-Group-Form.jpg), [TC06b](evidence/TC06b-Create-Group-Message.jpg) |
| TC07 | Mở `Tin nhắn mới`, tìm `0000000001` (A), bấm `Nhắn tin` và gửi tin. | Mở đúng `Phòng 101` cũ (không trùng phòng); gửi tin được. | Tìm thấy `Sinh viên A (0000000001)`, bấm `Nhắn tin` mở đúng `Phòng 101` cũ (giữ nguyên tin TC04) và gửi `test chat 1-1 TC07` (`08:49 Đã gửi`). | PASS | [TC07a](evidence/TC07a-Search-User-A.jpg), [TC07b](evidence/TC07b-Direct-Chat-Room101.jpg) |
| TC08 | Gửi ảnh từ thư viện; quan sát thanh tiến trình; chạm ảnh phóng to và đóng. | Ảnh gửi được, có tiến trình tải lên; xem phóng to và đóng lại được. | Đã gửi ảnh thư viện (`08:50 Đã gửi`) và ghi nhận thanh tiến trình `Đang tải ảnh lên... 99%` (`3.6 MB`). Chưa chụp ảnh bước mở phóng to `ImageViewerModal` và đóng lại trong phiên 02/01. | PARTIAL | [TC08a](evidence/TC08a-Image-Library-Sent.jpg), [TC08b](evidence/TC08b-Image-Upload-Progress.jpg) |
| TC09 | Chụp ảnh bằng máy ảnh và gửi; tắt quyền Camera trong Cài đặt iOS rồi bấm lại. | Gửi ảnh máy ảnh được khi cấp quyền; khi từ chối có thông báo, app không văng. | Chụp bằng camera (`Retake`/`Use Photo`) và gửi thành công (`08:50 Đã gửi`). Khi tắt quyền Camera: hiện popup `Cần cấp quyền truy cập` (`Đóng`/`Mở Cài đặt`) và thanh lỗi đỏ, app không văng. *(Chưa thử tắt riêng quyền Thư viện ảnh.)* | PASS | [TC09a](evidence/TC09a-Camera-Capture.jpg), [TC09b](evidence/TC09b-Camera-Photo-Sent.jpg), [TC09c](evidence/TC09c-Camera-Permission-Denied.jpg) |
| TC10 | Nhận/mở và gửi lần lượt PDF, DOCX, XLSX nhỏ qua API đính kèm thật. | Cả 3 loại gửi, tải và mở được; ghi riêng từng loại. | - **PDF (`IOS10-sample.pdf`, `604 B`):** nhận ở `Nhóm 103`, mở Share Sheet, xem đúng nội dung `UTH CHAT W3-IOS-10 PDF Sample` trong trình xem iOS; gửi ở `Phòng 101` (`09:01 Đã gửi`).<br>- **DOCX (`IOS10-sample.docx`, `966 B`):** nhận ở `Nhóm 103`, mở Share Sheet lưu về Tệp thành công; gửi ở `Phòng 101` (`09:01 Đã gửi`). *(Chưa chụp ảnh toàn màn hình nội dung DOCX.)*<br>- **XLSX (`IOS10-sample.xlsx`, `2 KB`):** nhận ở `Nhóm 103`, mở Share Sheet lưu về Tệp thành công (xem trước trong Tệp hiện `UTH CHAT W3-IOS-10 / Test / 10`); gửi ở `Phòng 101` (`09:01 Đã gửi`). *(Chưa chụp ảnh toàn màn hình XLSX.)* | PASS | [TC10a](evidence/TC10a-Documents-Received-Group103.png), [TC10b](evidence/TC10b-Document-Open-ShareSheet.jpg), [TC10c](evidence/TC10c-Documents-Sent-Room101.jpg), [TC10d](evidence/TC10d-PDF-Opened-Viewer.jpg) |
| TC11 | Kiểm tra tệp ngoài định dạng (`.txt`) và tệp PDF vượt `50 MiB` (`51 MiB` / `53,5 MB`). | Picker lọc hoặc báo lỗi hợp lệ; tệp quá lớn bị từ chối, không văng app. | Trong `Tệp/Gần đây` có đủ `IOS10-invalid.txt` và `IOS10-oversized-51MB.pdf`, nhưng khi mở từ nút 📎: `DocumentPicker` tự lọc ẩn hoàn toàn `.txt`; chọn `IOS10-oversized-51MB.pdf` báo thanh lỗi đỏ `Chỉ hỗ trợ tài liệu PDF, DOCX, XLSX tối đa 50 MB.`, không gửi tệp và app không văng. | PASS | [TC11a](evidence/TC11a-Files-Before-Filter.jpg), [TC11b](evidence/TC11b-Picker-Filtered-Invalid.jpg), [TC11c](evidence/TC11c-Oversized-50MB-Error.jpg) |
| TC12 | B đang ở `Phòng 101`: bật chế độ máy bay và tắt cả Wi-Fi/dữ liệu di động. | Hiện banner mất kết nối và nút `Kết nối lại`. | Thanh trạng thái iOS hiện biểu tượng máy bay (không Wi-Fi/di động); app hiện banner đỏ `Mất kết nối` kèm nút `Kết nối lại`, tin cũ giữ nguyên. | PASS | [TC12](evidence/TC12-Offline-Banner.jpg) |
| TC13 | Khi B offline, A gửi `IOS10-offline-1`, `IOS10-offline-2`, `IOS10-offline-3` qua WebSocket STOMP 1.2 thật (`ACK_SERVER` từng tin). B bật mạng lại. | Tự kết nối lại và nhận đủ 3 tin đúng thứ tự, mỗi tin 1 lần. | Bật lại Wi-Fi (không bấm `Kết nối lại`): app **tự chuyển sang banner vàng `Đang kết nối`**, kết nối lại thành công và đồng bộ đủ `3/3` tin `IOS10-offline-1` → `2` → `3` lúc `09:10`, đúng thứ tự, không trùng. | PASS | [TC13a](evidence/TC13a-Auto-Reconnecting.jpg), [TC13b](evidence/TC13b-Reconnect-Sync-3Messages.jpg) |
| TC14 | Đang đăng nhập B (có `Ghi nhớ đăng nhập`): vuốt đóng hẳn Expo Go rồi mở lại dự án. | Tự vào danh sách hội thoại; còn nguyên nhóm mới tạo và tin/tệp. | Tự vào thẳng màn `Hội thoại` của `Sinh viên B (0000000002)`, hiển thị đầy đủ `Phòng 101` (`IOS10-offline-3`), `Nhóm 103` (`[Tệp] IOS10-sample.xlsx`) và `IOS10_nhap` (`Phòng 104`). | PASS | [TC14](evidence/TC14-Relaunch-Remember.jpg) |
| TC15 | Đăng xuất B; mở lại; đăng nhập C (`0000000003`). | Về đăng nhập, thu hồi phiên cũ; C không có `Phòng 101`, không lộ tin/nháp riêng của B. | Bằng chứng bổ trợ DB (`auth_sessions`): phiên của B tạo lúc `09:18:26` chuyển `revoked = 1`. Khi đăng nhập `Sinh viên C (0000000003)`, danh sách chỉ có `Nhóm 103` và nhóm chung `IOS10_nhap` (`Phòng 104`), không có `Phòng 101` và không lộ tin/nháp riêng của B. | PASS | [TC15](evidence/TC15-Logout-Account-Isolation.jpg) |

## 4. Tổng hợp kết quả

| Chỉ số | Số lượng |
|---|---:|
| Tổng số ca kiểm thử trong kế hoạch | 15 |
| PASS | 14 |
| PARTIAL (thiếu ảnh bước con) | 1 (`TC08`) |
| FAIL | 0 |
| BLOCKED | 0 |
| NOT RUN | 0 |
| Ảnh minh chứng trong `evidence/` | 29 (28 ảnh ca + 1 ảnh phiên bản Expo Go) |

## 5. Vấn đề/lỗi ghi nhận nếu có

Không phát hiện lỗi ứng dụng (`FAIL`) trong các bước đã chạy.

### OBS-01 – Ghi nhận bổ sung về bằng chứng & dữ liệu chạy
- **`TC08` (đánh dấu `PARTIAL`):** chưa chụp ảnh bước chạm mở phóng to `ImageViewerModal` và đóng lại trong phiên 02/01 (bước gửi ảnh thư viện và thanh tiến trình upload `99%` đã có ảnh minh chứng đầy đủ).
- **`TC06`:** khi thực hiện thao tác trên thiết bị, nhóm mới được đặt tên `IOS10_nhap` (khác tên dự kiến ban đầu `IOS10-0201`); hành vi tạo nhóm 3 thành viên và gửi tin hoạt động bình thường.
- **`TC09` / `TC10`:** chưa thử tắt riêng quyền Thư viện ảnh (đã thử từ chối quyền Camera) và chưa chụp riêng ảnh mở toàn màn hình cho DOCX/XLSX (đã lưu qua Share Sheet, kiểm tra xem trước XLSX trong Tệp và mở toàn màn hình PDF).

## 6. Ghi chú phạm vi

- Kiểm thử thực hiện bằng **Expo Go `58.0.9`** trên iPhone 12 thật; chưa tương đương bản build IPA / TestFlight / App Store.
- Luồng gửi tin của Sinh viên A trong `TC04`, `TC10` và `TC13` đi qua REST/WebSocket STOMP 1.2 thật của backend local (có `ACK_SERVER` từng tin), không chèn SQL trực tiếp.
- Các vùng thông tin cá nhân ngoài phạm vi (hàng danh bạ chia sẻ trong ảnh Share Sheet `TC10b` và tên tệp cá nhân khác trong `TC11a`) đã được che trước khi đưa vào `evidence/`. Ảnh chụp nhầm ứng dụng khác hoặc ảnh để lộ một phần mật khẩu đều được loại bỏ.
- Không sửa mã nguồn ứng dụng trong PR kiểm thử này.
- Kiểm tra tĩnh bổ trợ: `cd mobile && npm run typecheck` đạt `exit 0`.
