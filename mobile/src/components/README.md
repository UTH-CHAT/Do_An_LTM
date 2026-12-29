# `src/components/` — Component UI dùng chung (W2-IOS-02)

- **Phạm vi:** Dùng chung cho cả **Nhóm 9 (Android)** và **Nhóm 11 (iOS)**. Không code trùng ở hai nơi.
- **Người implement chính (Tuần 2):** Nhóm 11 (iOS — Leader `@hoangphuc348589-hub`).
- **Quy ước thay đổi:** Đổi tên prop/kiểu trả về phải báo Leader Nhóm 9 (`@manltd0186-ux`) trước khi merge vì màn hình đăng nhập/điều hướng đang import từ `@/components`.

| Component | File | Trạng thái |
| --- | --- | --- |
| `AppButton` | `AppButton.tsx` | Đã có stub + props interface |
| `AppInput` | `AppInput.tsx` | Đã có stub + props interface |
| `Avatar` | `Avatar.tsx` | Đã có stub + props interface |
| `MessageBubble` | `MessageBubble.tsx` | Đã có stub + props interface |
| `ConnectionBanner` | `ConnectionBanner.tsx` | Thanh báo kết nối realtime (chỉ hiển thị; props: status, errorMessage, isOffline, onReconnect, testIDPrefix) |
