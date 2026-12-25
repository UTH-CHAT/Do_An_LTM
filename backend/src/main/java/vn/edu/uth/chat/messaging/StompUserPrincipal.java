package vn.edu.uth.chat.messaging;

import java.security.Principal;
import java.time.Instant;

/**
 * Danh tính người dùng gắn với phiên STOMP sau khi xác thực JWT tại frame {@code CONNECT}.
 * {@link #getName()} trả {@code userId} dạng chuỗi để khớp đích {@code /user/queue/realtime}.
 */
public final class StompUserPrincipal implements Principal {

	private final Long userId;

	private final String authSessionId;

	private final Instant expiresAt;

	public StompUserPrincipal(Long userId, String authSessionId, Instant expiresAt) {
		this.userId = userId;
		this.authSessionId = authSessionId;
		this.expiresAt = expiresAt;
	}

	@Override
	public String getName() {
		return userId.toString();
	}

	public Long getUserId() {
		return userId;
	}

	public String getAuthSessionId() {
		return authSessionId;
	}

	public Instant getExpiresAt() {
		return expiresAt;
	}

	public boolean isExpired(Instant now) {
		return expiresAt == null || !now.isBefore(expiresAt);
	}
}
