# Mobile — UTH CHAT

Android và iOS dùng chung một bộ code trong thư mục này. Hướng dẫn riêng cho iPhone nằm ở [docs/ios.md](docs/ios.md).

- **Quy ước duyệt:** PR sửa phần dùng chung (`package.json`, `app.config.ts`, khung điều hướng…) chỉ cần một Leader duyệt, nhưng phải báo Leader kia trước khi merge.
- **Stack:** React Native, TypeScript, **Expo Development Build** (bắt buộc, không dùng Expo Go vì cần native module WebRTC & LiveKit), Expo Router, Expo SQLite, Expo SecureStore, Expo Network, WebRTC Native SDK, LiveKit React Native SDK.
- **Lưu ý Tuần 1:**
  - Tạo một Development Build có sẵn cả `WebRTC Native SDK` và `LiveKit React Native SDK` để test trên thiết bị thật (quyền camera/mic, chuyển mạng Wi-Fi ↔ 4G, khôi phục app).
  - Dùng chung hợp đồng dữ liệu tại `docs/contracts/` với Frontend Web và Backend.
