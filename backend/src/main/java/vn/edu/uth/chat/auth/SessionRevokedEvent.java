package vn.edu.uth.chat.auth;

/**
 * Sự kiện nội bộ phát sau khi phiên đăng nhập đã bị thu hồi thành công trong DB (commit xong).
 * Module {@code messaging} lắng nghe sự kiện này để ngắt các kết nối WebSocket thuộc phiên đó.
 */
public record SessionRevokedEvent(String sessionId) {
}
