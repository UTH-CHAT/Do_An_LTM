package vn.edu.uth.chat.auth;

import java.time.Instant;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/** Một phiên đăng nhập, tức một dòng trong bảng {@code auth_sessions} (xem V5__create_auth_sessions.sql). */
@Entity
@Table(name = "auth_sessions")
class AuthSession {

	/** sid: UUID, cũng nằm trong claim {@code sid} của access token. */
	@Id
	@Column(length = 36)
	private String id;

	@Column(name = "user_id", nullable = false)
	private Long userId;

	@Column(name = "refresh_token_hash", nullable = false, unique = true, length = 64)
	private String refreshTokenHash;

	@Column(name = "remember_me", nullable = false)
	private boolean rememberMe;

	@Column(name = "expires_at", nullable = false)
	private Instant expiresAt;

	/** Null nghĩa là phiên chưa đăng xuất. */
	@Column(name = "revoked_at")
	private Instant revokedAt;

	protected AuthSession() {
		// JPA cần constructor rỗng.
	}

	AuthSession(String id, Long userId, String refreshTokenHash, boolean rememberMe, Instant expiresAt) {
		this.id = id;
		this.userId = userId;
		this.refreshTokenHash = refreshTokenHash;
		this.rememberMe = rememberMe;
		this.expiresAt = expiresAt;
	}

	String getId() {
		return id;
	}

	Long getUserId() {
		return userId;
	}

	boolean isRememberMe() {
		return rememberMe;
	}

	Instant getExpiresAt() {
		return expiresAt;
	}

	boolean isRevoked() {
		return revokedAt != null;
	}

	boolean isExpired(Instant now) {
		return !now.isBefore(expiresAt);
	}
}
