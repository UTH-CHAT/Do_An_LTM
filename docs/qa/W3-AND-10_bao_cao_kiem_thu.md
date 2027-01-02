# Báo cáo kiểm thử Android — W3-AND-10

- **Ngày thực hiện:** 31/12/2026 – 01/01/2027 (đã chạy lại kiểm thử chéo trên **2 máy ảo Android** ngày 01/01/2027)
- **Phiên bản mã nguồn:**
  - Mobile: `origin/dev/mobile` @ `1cfd2b5` (đã gồm PR #107, #111, #115, #118, #119; `npm run typecheck` đạt 0 lỗi)
  - Backend: `origin/dev/backend` @ `1cd77f2` (đã gồm W3-BE-04, W3-BE-07, W3-BE-08; Flyway V1–V9)
- **Môi trường kiểm thử:**
  - Máy ảo 1 (A — `0000000001`): `UTH_CHAT_Android` (`emulator-5554`, `-gpu swiftshader_indirect`, hiển thị đầy đủ)
  - Máy ảo 2 (B — `0000000002`): `Pixel_7_test` (`emulator-5556`, `-gpu swiftshader_indirect`, hiển thị đầy đủ)
  - Backend local: Docker MySQL 8.0 (`uth-mysql`, `healthy`) + Spring Boot (`http://localhost:8082`, `UP`)
  - Bản build QA APK (`x86_64`, `32.33 MB`): cấu hình tạm `http://10.0.2.2:8082` + `usesCleartextTraffic="true"` **chỉ trong worktree kiểm thử riêng** để kết nối trực tiếp backend local (trên nhánh gốc `dev/mobile` vẫn giữ quy tắc bắt buộc `https://`/`wss://`).

---

## Tổng quan kết quả

| Trạng thái | Số ca | Ghi chú |
|---|---:|---|
| **Đạt** | 27 | Đã kiểm lại `GT-05` (PDF qua `DocumentsUI`, chặn >50 MB, ảnh qua `PhotoPicker`, xem ảnh phóng to, từ chối quyền Camera) |
| **Lỗi nhẹ / Cần chỉnh** | 5 | `NT-05` (`N(`), `GT-04` (20 MB vs 50 MB), `GT-05d` (auto-scroll che PDF & chưa mở/tải PDF trên bản APK `1cfd2b5`), tab phụ chưa làm |
| **Tổng cộng** | **32** | Bao phủ đủ 7 nhóm yêu cầu của `W3-AND-10` |

---

## Bảng kết quả kiểm thử chi tiết

### 1. Đăng nhập

| Mã ca | Kịch bản kiểm thử | Các bước chính | Kết quả mong đợi | Kết quả thực tế | Trạng thái | Ảnh |
|---|---|---|---|---|---|---|
| `DN-01` | Bỏ trống tài khoản/mật khẩu | Mở app → bấm **Đăng nhập** khi 2 ô trống | Hiện thông báo yêu cầu nhập thông tin | Hiện `Vui lòng nhập MSSV hoặc tên đăng nhập.` | **Đạt** | [DN01_empty_login.png](./screenshots/DN01_empty_login.png) |
| `DN-02` | Sai mật khẩu | Nhập `0000000001` / `WrongPass123` → bấm **Đăng nhập** | Trả 401, báo lỗi chung không lộ thông tin | Hiện `Thông tin đăng nhập không hợp lệ.` | **Đạt** | [DN02_wrong_password.png](./screenshots/DN02_wrong_password.png) |
| `DN-03` | Tài khoản bị khóa (`LOCKED`) | Nhập `0000000005` / `<mật-khẩu-dev>` → bấm **Đăng nhập** | Từ chối đăng nhập, không lộ trạng thái khóa | Backend trả 401 `INVALID_CREDENTIALS`, app hiện `Thông tin đăng nhập không hợp lệ.` | **Đạt** | *(ẩn ảnh — SEC-17)* |
| `DN-04` | Tài khoản quản trị đăng nhập mobile | Nhập `admin01` / `<mật-khẩu-dev>` → bấm **Đăng nhập** | Chặn đăng nhập và hướng dẫn sang Web Admin | Hiện `Tài khoản quản trị vui lòng đăng nhập trên UTH CHAT Web Admin.` | **Đạt** | *(ẩn ảnh — SEC-17)* |
| `DN-05` | Hiện / Ẩn mật khẩu | Nhập mật khẩu → bấm nút **Hiện** | Hiện rõ mật khẩu, nút đổi thành **Ẩn** | Hiển thị `WrongPass123`, nút đổi sang **Ẩn** | **Đạt** | [DN05_show_password.png](./screenshots/DN05_show_password.png) |
| `DN-06` | Đăng nhập thành công (`rememberMe=true`) | Nhập `0000000002` / `<mật-khẩu-dev>`, tích **Ghi nhớ đăng nhập** → bấm **Đăng nhập** | Vào danh sách **Hội thoại**, thấy đúng tên/MSSV và danh sách phòng | Vào `Hội thoại` (`Sinh viên B (0000000002)`), thấy phòng `101` (badge chưa đọc `2`) và `103` | **Đạt** | [DN06_conversations.png](./screenshots/DN06_conversations.png) |

### 2. Nhắn tin

| Mã ca | Kịch bản kiểm thử | Các bước chính | Kết quả mong đợi | Kết quả thực tế | Trạng thái | Ảnh |
|---|---|---|---|---|---|---|
| `NT-01` | Mở phòng 101 & tải lịch sử cũ | Từ danh sách bấm `Phòng 101 · Chat 1–1` | Tải đầy đủ tin cũ theo thứ tự `seq`, chia ngày | Hiện dải `Hôm qua`, đủ 4 tin cũ và dòng `Đã hiển thị toàn bộ lịch sử tin nhắn` | **Đạt** | [NT01_room101_history.png](./screenshots/NT01_room101_history.png) |
| `NT-02` | Gửi tin nhắn mới trong phòng 101 | Nhập `QA test W3-AND-10` → bấm Gửi | Lưu DB, hiện `Hôm nay` và nhãn `Đã gửi` | Hiển thị `QA test W3-AND-10`, giờ `00:14`, trạng thái **`Đã gửi`** | **Đạt** | [NT02_sent_msg.png](./screenshots/NT02_sent_msg.png) |
| `NT-03` | Giữ bản nháp riêng từng phòng (`W3-AND-14`) | Gõ `Ban nhap 101` (không gửi) → Back → mở phòng 103 → quay lại phòng 101 | Phòng 103 ô nhập trống; quay lại 101 vẫn giữ `Ban nhap 101` | Phòng 103 trống, quay lại phòng 101 giữ nguyên `Ban nhap 101` | **Đạt** | [NT03_room103_no_draft.png](./screenshots/NT03_room103_no_draft.png), [NT03_room101_draft_kept.png](./screenshots/NT03_room101_draft_kept.png) |
| `NT-04` | Xóa badge chưa đọc & cập nhật preview | Đọc phòng 101, gửi tin → bấm Back về danh sách | Badge `2` biến mất, preview cập nhật `Bạn: QA test W3-AND-10` | Đúng như mong đợi | **Đạt** | [NT02_sent_msg.png](./screenshots/NT02_sent_msg.png) |
| `NT-05` | Avatar chữ viết tắt của `Nhóm 103 (A-B-C)` | Quan sát danh sách hội thoại / header phòng 103 trên cả 2 máy | Hiển thị chữ cái/số hợp lệ (vd: `N1` / `N3` / `NH`) | Hiển thị **`N(`** trên **cả `emulator-5554` lẫn `emulator-5556`** | **Lỗi nhẹ** | [2E_5554_A_convos.png](./screenshots/2E_5554_A_convos.png) |
| `NT-06` | Thông báo trong app khi có tin ở phòng khác (`W3-AND-02`) | B (`5556`) mở **Phòng 104**, A (`5554`) gửi `Ping 2EMU realtime` vào **Phòng 101** | B hiện banner thông báo phòng 101 | Banner hiện ngay: `SA \| Sinh viên A \| Phòng 101 \| Ping 2EMU realtime` | **Đạt** | [2E_B_inapp_notif.png](./screenshots/2E_B_inapp_notif.png) |
| `NT-07` | Trạng thái *Đã gửi* / *Đã xem* realtime (`W3-AND-13`) | A gửi tin khi B chưa mở phòng `101` → sau đó B mở phòng `101` | A hiện `Đã gửi`, ngay khi B mở thì đổi thành `Đã xem` | Đúng như mong đợi: `20:06 Đã gửi` → `20:06 Đã xem` | **Đạt** | [2E_A_da_gui.png](./screenshots/2E_A_da_gui.png), [2E_A_da_xem.png](./screenshots/2E_A_da_xem.png) |

### 3. Tạo nhóm (`W3-AND-11`)

| Mã ca | Kịch bản kiểm thử | Các bước chính | Kết quả mong đợi | Kết quả thực tế | Trạng thái | Ảnh |
|---|---|---|---|---|---|---|
| `TN-01` | Chặn tạo nhóm khi rỗng | Mở **Tạo nhóm mới** → bấm **Tạo nhóm** khi chưa đặt tên và chưa chọn thành viên | Không gọi API, nút bị khóa | Không tạo nhóm, vẫn giữ ở màn hình tạo nhóm | **Đạt** | [TN00_create_group.png](./screenshots/TN00_create_group.png) |
| `TN-02` | Tìm người dùng & chọn nhiều thành viên | Nhập tên `Nhom QA W3`, tìm `0000000` → chọn `Sinh viên A` và `Sinh viên C` | Hiện đúng kết quả (loại trừ bản thân và user khóa), hiện danh sách đã chọn | Tìm thấy A (`0000000001`), C (`0000000003`); chọn đủ hiện `Thành viên đã chọn (02)` và nút `Tạo nhóm (2 thành viên)` | **Đạt** | [TN02_both_selected.png](./screenshots/TN02_both_selected.png) |
| `TN-03` | Tạo nhóm thành công & mở khung chat | Bấm **Tạo nhóm (2 thành viên)** | Tạo phòng mới trong DB, tự mở khung chat nhóm | Tạo và mở **`Nhom QA W3`** (`Phòng 104 · Nhóm · 3 thành viên`) | **Đạt** | [TN03_group_created.png](./screenshots/TN03_group_created.png) |
| `TN-04` | Nhắn tin trong nhóm mới & kiểm tra phía thành viên A | Gửi `Chao nhom 104` trên B → gọi API `GET /api/v1/conversations` bằng token A | A thấy nhóm `104: Nhom QA W3` đứng đầu danh sách | Tin hiện `Đã gửi` trên B; API phía A trả về `104:Nhom QA W3` ở vị trí đầu tiên | **Đạt** | [TN04_group_msg.png](./screenshots/TN04_group_msg.png) |

### 4. Gửi tệp & ảnh (`W3-IOS-12`, `W3-IOS-13`)

| Mã ca | Kịch bản kiểm thử | Các bước chính | Kết quả mong đợi | Kết quả thực tế | Trạng thái | Ảnh |
|---|---|---|---|---|---|---|
| `GT-01` | Upload tệp PDF hợp lệ (API) | `POST /api/v1/conversations/104/attachments` với `uth_test_doc.pdf` | HTTP `201`, lưu file và metadata DB | Trả `201`: `{"id":"1","fileName":"uth_test_doc.pdf","contentType":"application/pdf","size":316}` | **Đạt** | — |
| `GT-02` | Upload ảnh PNG hợp lệ (API) | `POST /api/v1/conversations/104/attachments` với `uth_test_image.png` | HTTP `201`, lưu file và metadata DB | Trả `201`: `{"id":"2","fileName":"uth_test_image.png","contentType":"image/png","size":91541}` | **Đạt** | — |
| `GT-03` | Chặn đuôi tệp không hỗ trợ (API) | `POST /api/v1/conversations/104/attachments` với `bad.exe` | HTTP `415 UNSUPPORTED_FILE_TYPE` | Trả `415`: `Chỉ hỗ trợ ảnh (JPG, JPEG, PNG, WEBP, GIF) và tài liệu (PDF, DOCX, XLSX).` | **Đạt** | — |
| `GT-04` | Sheet chọn ảnh trên mobile | Trong phòng 104 bấm biểu tượng **Ảnh** (`chat-image-picker-button`) | Mở sheet có 2 lựa chọn thư viện / máy ảnh | `uiautomator` xác nhận sheet hiển thị: `Gửi hình ảnh \| Hỗ trợ JPG, JPEG, PNG, WEBP, GIF · Tối đa 20 MB \| Chọn từ thư viện ảnh \| Chụp ảnh bằng máy ảnh \| Hủy`. **Lưu ý:** `imagePicker.ts` giới hạn ảnh `20 MB`, backend `application.yml` cấu hình `50 MB`. | **Lỗi nhẹ** | — |
| `GT-05a` | Chọn & gửi PDF qua `DocumentsUI` | Trong phòng `101`, bấm nút kẹp giấy → chọn `uth_test_doc.pdf` (`316 B`) → bấm Gửi | Mở `DocumentsUI`, upload và hiện trong khung chat | Mở `DocumentsUI` ngay, hiện preview tệp trên ô nhập, upload & hiện `📎 uth_test_doc.pdf (0.00 MB) \| 11:19 \| Đã gửi`. Backend cho A tải `HTTP 200, 316 bytes`. | **Đạt** | [GT05a_docui.png](./screenshots/GT05a_docui.png), [GT05d_scrolled_mid.png](./screenshots/GT05d_scrolled_mid.png) |
| `GT-05b` | Chặn tệp PDF quá 50 MB qua `DocumentsUI` | Bấm kẹp giấy → vào `Downloads` → chọn `oversize_51mb.pdf` (`53.48 MB`) | Báo lỗi rõ, không upload, không văng app | Hiện banner đỏ **`Chỉ hỗ trợ tài liệu PDF, DOCX, XLSX tối đa 50 MB.`**, không văng app | **Đạt** | [GT05b_oversize_alert.png](./screenshots/GT05b_oversize_alert.png) |
| `GT-05c` | Chọn & gửi ảnh qua `PhotoPicker` + xem phóng to (`W3-IOS-12`, `W3-IOS-15`) | Bấm **Gửi ảnh** → `Chọn từ thư viện ảnh` → chọn ảnh → `Done` → chạm vào ảnh trong chat | Upload, hiện ảnh trong chat, chạm mở zoom viewer | Mở `com.google.android.photopicker.MainActivity`, upload & hiện ảnh (`11:24 Đã gửi`), chạm mở `ImageViewerModal`. Backend cho A tải `HTTP 200, 91,541 bytes`. | **Đạt** | [GT05c_image_visible.png](./screenshots/GT05c_image_visible.png), [GT05c_image_viewer.png](./screenshots/GT05c_image_viewer.png) |
| `GT-05d` | Mở/tải PDF & auto-scroll sau khi gửi (trên APK `1cfd2b5`) | Gửi xong PDF → quan sát cuối danh sách → cuộn tay → chạm bong bóng `📎 uth_test_doc.pdf (0.00 MB)` | Tự cuộn thấy bong bóng PDF; chạm để tải/mở tệp | **1)** Bong bóng PDF bị che dưới thanh nhập tin nhắn cả lúc mới gửi lẫn khi mở lại phòng; **2)** Hiện `(0.00 MB)` và chạm vào không mở tệp. *(Code mới `eeb63e0` sau PR #124 đã thêm `formatByteSize` + `openRemoteDocument` qua `Sharing.shareAsync` — cần rebuild APK mới để xác nhận lại.)* | **Lỗi** | [GT05a_pdf_sent.png](./screenshots/GT05a_pdf_sent.png), [GT05d_scrolled_mid.png](./screenshots/GT05d_scrolled_mid.png) |
| `GT-05e` | Từ chối quyền Camera không văng app | Thu hồi quyền `CAMERA` → bấm **Gửi ảnh** → `Chụp ảnh bằng máy ảnh` → `Don't allow` | Báo thông báo rõ, không văng app | Hiện hộp thoại **`Cần cấp quyền truy cập` / `ĐÓNG` / `MỞ CÀI ĐẶT`** kèm banner lỗi, app không văng | **Đạt** | [GT05e_denied.png](./screenshots/GT05e_denied.png) |

### 5. Mất mạng (`W3-AND-08`, `W3-IOS-04`, `W3-IOS-11`)

| Mã ca | Kịch bản kiểm thử | Các bước chính | Kết quả mong đợi | Kết quả thực tế | Trạng thái | Ảnh |
|---|---|---|---|---|---|---|
| `MM-01` | Tắt Wi-Fi & Data trong phòng chat (`W3-AND-08`) | B (`5556`) đang ở phòng `101` → `svc wifi disable` & `svc data disable` | Thanh trạng thái báo mất kết nối và khóa nút Gửi | Hiện banner **`Mất kết nối \| Kết nối lại`**, `chat-send-button` bị khóa (`enabled=false`) | **Đạt** | [2E_B_offline_chat.png](./screenshots/2E_B_offline_chat.png) |
| `MM-02` | Bật lại mạng → tự kết nối lại | `svc wifi enable` & `svc data enable` → chờ 6 giây | Tự kết nối lại WebSocket, banner ẩn đi | Banner **`Mất kết nối`** tự biến mất, danh sách phòng giữ nguyên không trùng | **Đạt** | [MM03_reconnected.png](./screenshots/MM03_reconnected.png) |
| `MM-03` | Tự bù tin bị lỡ khi có mạng lại (`W3-IOS-11`) | B (`5556`) mất mạng → A (`5554`) gửi `Offline miss 1`, `Offline miss 2` → B bật mạng lại | B nhận đủ 2 tin đúng thứ tự, không trùng | B tự động hiển thị đủ **`Offline miss 1`** (`20:07`) và **`Offline miss 2`** (`20:07`), đúng thứ tự, **không trùng** | **Đạt** | [2E_A_sent2.png](./screenshots/2E_A_sent2.png), [2E_B_synced_101.png](./screenshots/2E_B_synced_101.png) |

### 6. Mở lại app (`W3-AND-05`)

| Mã ca | Kịch bản kiểm thử | Các bước chính | Kết quả mong đợi | Kết quả thực tế | Trạng thái | Ảnh |
|---|---|---|---|---|---|---|
| `MO-01` | Tắt hẳn app rồi mở lại (`rememberMe=true`) | `am force-stop vn.uth.chat` → mở lại app | Vào thẳng màn **Hội thoại**, không bắt đăng nhập lại | Tự động vào thẳng **`Hội thoại`** (`Sinh viên B (0000000002)`), còn đủ phòng `104`, `101`, `103` | **Đạt** | [DX01_profile_screen.png](./screenshots/DX01_profile_screen.png) |
| `MO-02` | Tắt hẳn app rồi mở lại (`rememberMe=false`) | Trên `emulator-5554`, đăng nhập `0000000001` **không tích** *Ghi nhớ đăng nhập* → `am force-stop` → mở lại | Phải quay về màn Đăng nhập | Quay về đúng màn **`Đăng nhập`** (`UTH CHAT \| Chào mừng trở lại \| Đăng nhập để kết nối`) | **Đạt** | [2E_MO02_no_remember.png](./screenshots/2E_MO02_no_remember.png) |

### 7. Đăng xuất (`W3-AND-04`, `W3-IOS-05`)

| Mã ca | Kịch bản kiểm thử | Các bước chính | Kết quả mong đợi | Kết quả thực tế | Trạng thái | Ảnh |
|---|---|---|---|---|---|---|
| `DX-01` | Màn hình Cá nhân | Bấm tab **Cá nhân** | Hiện đúng tên, MSSV, vai trò và nút **Đăng xuất** | Hiện `Sinh viên B`, `Sinh viên - MSSV: 0000000002`, các mục cài đặt và nút **`Đăng xuất`** | **Đạt** | [DX01_profile_screen.png](./screenshots/DX01_profile_screen.png) |
| `DX-02` | Xác nhận Đăng xuất | Bấm **Đăng xuất** → hộp thoại hỏi xác nhận → bấm **ĐĂNG XUẤT** | Ngắt kết nối, xóa phiên, quay về màn **Đăng nhập** | Hiện hộp thoại `Bạn có chắc muốn đăng xuất khỏi UTH CHAT trên thiết bị này?`; bấm **ĐĂNG XUẤT** quay về màn Đăng nhập | **Đạt** | [DX02_after_logout.png](./screenshots/DX02_after_logout.png), [DX02_logged_out_final_ok.png](./screenshots/DX02_logged_out_final_ok.png) |
| `DX-03` | Mở lại app sau khi đăng xuất | `am force-stop vn.uth.chat` → mở lại app | Vẫn ở màn Đăng nhập (không tự vào lại) | Mở lại ở màn **`Đăng nhập`** | **Đạt** | [DX03_reopen_logged_out_final.png](./screenshots/DX03_reopen_logged_out_final.png) |

---

## Chi tiết các ca lỗi & cách làm lại (Steps to Reproduce)

### Lỗi 1 — `NT-05` (Nhẹ · Giao diện): Avatar chữ viết tắt của nhóm có ngoặc hiển thị `N(`
- **Mức độ:** Thấp (UI)
- **Điều kiện trước khi thử:** Đã đăng nhập tài khoản thành viên của `Nhóm 103 (A-B-C)` (ví dụ `0000000002` / `<mật-khẩu-dev>`).
- **Cách làm lại:**
  1. Mở app **UTH CHAT** trên Android.
  2. Đăng nhập bằng `0000000002` / `<mật-khẩu-dev>`.
  3. Tại màn hình **Hội thoại**, nhìn vào vòng tròn avatar bên trái của hàng **`Nhóm 103 (A-B-C)`** (hoặc bấm mở phòng `103` và nhìn avatar trên header).
- **Kết quả mong đợi:** Hiển thị 2 ký tự chữ cái/số hợp lệ (ví dụ: `N1`, `N3` hoặc `NH`).
- **Kết quả thực tế:** Avatar hiển thị **`N(`** trên cả `emulator-5554` và `emulator-5556` (lấy cả ký tự ngoặc `(` từ tên nhóm).
- **Đề xuất sửa:** Khi tách chữ viết tắt avatar, lọc bỏ ký tự đặc biệt (chỉ giữ `/\p{L}|\p{N}/u`) trước khi lấy 2 ký tự đầu.
- **Ảnh chụp:**

![Avatar nhóm 103 hiển thị N( trên emulator-5556](./screenshots/DN06_conversations.png)

![Avatar nhóm 103 hiển thị N( trên emulator-5554](./screenshots/2E_5554_A_convos.png)

### Lỗi 2 — `GT-04` (Nhẹ · Nội dung/Spec): Giới hạn dung lượng ảnh trên UI ghi `20 MB`, chưa khớp backend `50 MB`
- **Mức độ:** Thấp (lệch thông báo so với cấu hình/spec)
- **Điều kiện trước khi thử:** Đã đăng nhập và kết nối backend bình thường.
- **Cách làm lại:**
  1. Từ màn hình **Hội thoại**, bấm mở một phòng chat bất kỳ (ví dụ **Phòng 101** hoặc **Phòng 104**).
  2. Ở thanh nhập tin nhắn phía dưới, bấm biểu tượng **Gửi ảnh** (cạnh nút kẹp giấy đính kèm tệp).
  3. Đọc dòng chữ mô tả ngay dưới tiêu đề **`Gửi hình ảnh`** trên bảng chọn vừa hiện lên.
- **Kết quả mong đợi:** Ghi đúng giới hạn theo backend và spec (đồng nhất `50 MB` hoặc ghi rõ chính sách riêng nếu ảnh giới hạn `20 MB`).
- **Kết quả thực tế:** Sheet trên app ghi **`Hỗ trợ JPG, JPEG, PNG, WEBP, GIF · Tối đa 20 MB`**, trong khi `backend/src/main/resources/application.yml` cấu hình `spring.servlet.multipart.max-file-size: 50MB` (và task `W3-IOS-13` ghi chặn tệp quá `50 MB`).
- **Đề xuất sửa:** Thống nhất lại với PM/backend xem ảnh có giới hạn riêng `20 MB` hay dùng chung `50 MB`, sau đó cập nhật lại thông báo hoặc kiểm tra dung lượng tương ứng.

### Lỗi 3 — `GT-05d` (Trên bản APK `1cfd2b5`): Bong bóng PDF bị che dưới thanh nhập & chạm không mở tệp
- **Mức độ:** Trung bình (UX / chức năng tải tệp trên bản `1cfd2b5`)
- **Điều kiện trước khi thử:** Đã đăng nhập `0000000002` / `<mật-khẩu-dev>` và mở **Phòng 101**.
- **Cách làm lại:**
  1. Bấm nút kẹp giấy (`Đính kèm tệp PDF, DOCX, XLSX`) → chọn `uth_test_doc.pdf` (`316 B`) trong `DocumentsUI` → bấm **Gửi**.
  2. Quan sát cuối khung chat ngay sau khi gửi (và thử bấm Back rồi mở lại phòng `101`).
  3. Cuộn tay lên trong vùng tin nhắn để lộ bong bóng **`📎 uth_test_doc.pdf (0.00 MB)`**.
  4. Chạm trực tiếp vào bong bóng đó.
- **Kết quả thực tế:**
  1. Cả ngay sau khi gửi lẫn khi mở lại phòng `101`, bong bóng PDF mới nhất bị **che khuất phía sau thanh nhập tin nhắn** (chỉ ló mép xanh phía trên) cho tới khi người dùng cuộn tay lên.
  2. Dung lượng hiển thị `(0.00 MB)` thay vì `316 B`.
  3. Chạm vào bong bóng không mở/tải tệp (không kích hoạt `Sharing.shareAsync`).
- **Ghi chú:** Kiểm tra mã nguồn mới nhất `origin/dev/mobile` @ `eeb63e0` (PR #124 `feat/W3-IOS-13-file-attachment`) đã bổ sung `formatByteSize` và `openRemoteDocument` (`Sharing.shareAsync`). Cần **build lại APK mới từ `eeb63e0`** và kiểm lại mục 2 & 3 (kèm kiểm tra lại lỗi auto-scroll).
- **Ảnh chụp:**

![Bong bóng PDF bị che dưới thanh nhập](./screenshots/GT05a_pdf_sent.png)

![Bong bóng PDF sau khi cuộn tay lên](./screenshots/GT05d_scrolled_mid.png)

### Lưu ý 3 (Phạm vi tuần 3): Các tab phụ hiện hiển thị Alert "đang phát triển"
- **Cách làm lại:** Tại màn hình **Hội thoại**, bấm lần lượt vào các tab **Danh bạ**, **Cuộc gọi**, **Lịch**, **Tệp** ở thanh dưới (hoặc mục **Hỗ trợ & Trợ giúp** trong tab **Cá nhân**).
- **Thực tế:** App hiện hộp thoại `Tính năng đang được phát triển và sẽ sớm ra mắt.` (chỉ có 1 nút `OK`). Đúng phạm vi tuần 3, không tính là lỗi nghiêm trọng.

---

## Phụ lục ảnh chụp các ca tiêu biểu

### Màn hình đăng nhập
![Màn hình đăng nhập](./screenshots/00_emu5556_login.png)

### Gửi tin nhắn phòng 101 thành công
![Gửi tin nhắn phòng 101 thành công](./screenshots/NT02_sent_msg.png)

### Giữ bản nháp riêng phòng 101
![Giữ bản nháp riêng phòng 101](./screenshots/NT03_room101_draft_kept.png)

### Tạo nhóm Nhom QA W3 - chọn 2 thành viên
![Tạo nhóm Nhom QA W3 - chọn 2 thành viên](./screenshots/TN02_both_selected.png)

### Nhóm 104 đã tạo và gửi tin nhắn
![Nhóm 104 đã tạo và gửi tin nhắn](./screenshots/TN04_group_msg.png)

### Thông báo trong app trên B khi A gửi vào phòng 101 (`W3-AND-02`)
![Thông báo trong app](./screenshots/2E_B_inapp_notif.png)

### Đã gửi → Đã xem trên A (`W3-AND-13`)
![Đã gửi](./screenshots/2E_A_da_gui.png)

![Đã xem](./screenshots/2E_A_da_xem.png)

### Banner mất mạng trong phòng chat (`W3-AND-08`)
![Banner mất mạng](./screenshots/2E_B_offline_chat.png)

### Bù đủ 2 tin bị lỡ khi có mạng lại (`W3-IOS-11`)
![Bù tin khi có mạng lại](./screenshots/2E_B_synced_101.png)

### Mở lại app khi không tích Ghi nhớ đăng nhập (`MO-02`)
![Mở lại app không tích ghi nhớ](./screenshots/2E_MO02_no_remember.png)

### Màn Cá nhân và nút Đăng xuất (`DX-01`)
![Màn Cá nhân và nút Đăng xuất](./screenshots/DX01_profile_screen.png)
