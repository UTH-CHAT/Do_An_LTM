## Mô tả thay đổi
<!-- Mô tả ngắn gọn thay đổi thuộc module nào (auth, messaging, web, mobile, infra...) -->

## Liên kết yêu cầu (SRS / Jira)
- Mã yêu cầu (ví dụ: `FR-MSG-01`, `SEC-05`, `HYB-02`):

## Checklist trước khi Review
- [ ] Không chứa secret, token, mật khẩu hoặc file `.env` (SEC-17).
- [ ] Đã kiểm tra quyền truy cập ở Backend (không chỉ ẩn UI) nếu có thay đổi API/STOMP.
- [ ] Nếu thay đổi REST API hoặc Envelope STOMP/P2P, đã cập nhật tài liệu trong `docs/contracts/`.
- [ ] Đã chạy build/test cục bộ không lỗi.
