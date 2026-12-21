# Mobile iOS — UTH CHAT

Thư mục dành cho ứng dụng iPhone. Android nằm ở [`mobile/`](../mobile/) và hai nền tảng dùng chung hợp đồng giao tiếp tại [`docs/contracts/`](../docs/contracts/). Hiện thư mục mới có tài liệu định hướng cho dự án iOS.

## Công nghệ dự kiến

- React Native, TypeScript và Expo Development Build cho các mô-đun native của WebRTC và LiveKit. Dùng Expo Development Build khi thử các tính năng này trên iPhone.
- Expo Router để điều hướng, Expo SQLite để lưu lịch sử và hàng đợi tin nhắn, Expo Network để theo dõi kết nối và Expo SecureStore để lưu refresh token trong iOS Keychain.
- WebRTC Native SDK cho gọi 1-1 và P2P DataChannel, LiveKit React Native SDK cho họp nhóm.

## Thiết lập bản dựng iOS

- Dùng Xcode trên macOS để phát triển và gỡ lỗi trên iOS Simulator, hoặc dùng EAS Build để tạo bản dựng trên đám mây từ Windows.
- Chốt Bundle ID, chứng chỉ ký và provisioning profile trước khi cài bản dựng trên iPhone thật. Chuẩn bị tài khoản Apple Developer khi ký bản dựng thiết bị qua EAS Build.
- Khai báo mục đích dùng camera và micrô trong `Info.plist`. Xin quyền khi người dùng bắt đầu gọi hoặc ghi âm. Khi đăng xuất, xóa refresh token khỏi SecureStore và thu hồi phiên trên máy chủ.
- Theo phạm vi tính năng, xem xét APNs qua Firebase Cloud Messaging cho thông báo tin nhắn, PushKit và CallKit cho cuộc gọi VoIP đến khi ứng dụng chạy nền, ReplayKit cho chia sẻ màn hình và TestFlight để phân phối bản thử nghiệm.

## Kiểm thử trên iPhone thật

- Gửi tin nhắn khi mất mạng, đưa ứng dụng xuống nền và mở lại khi có mạng. Kiểm tra kết nối lại WebSocket, đồng bộ tin còn thiếu và xác nhận người nhận chỉ thấy một bản tin.
- Thử gọi hai chiều với Android và Web, tham gia phòng LiveKit, chuyển Wi-Fi sang mạng di động và xác nhận vẫn nhắn tin được khi từ chối quyền camera hoặc micrô.
