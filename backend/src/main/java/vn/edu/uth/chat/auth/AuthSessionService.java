package vn.edu.uth.chat.auth;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Instant;
import java.util.HexFormat;
import java.util.Optional;
import java.util.UUID;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Lưu, tra cứu, xoay token và thu hồi phiên đăng nhập. Database chỉ giữ hash của refresh token, không giữ token thật. */
@Service
class AuthSessionService {

	private final AuthSessionRepository sessions;

	AuthSessionService(AuthSessionRepository sessions) {
		this.sessions = sessions;
	}

	/** @return sid của phiên vừa lưu */
	@Transactional
	String create(Long userId, String refreshToken, boolean rememberMe, Instant expiresAt) {
		String sid = UUID.randomUUID().toString();
		sessions.save(new AuthSession(sid, userId, hash(refreshToken), rememberMe, expiresAt));
		return sid;
	}

	Optional<AuthSession> find(String sid) {
		return sessions.findById(sid);
	}

	Optional<AuthSession> findByRefreshToken(String refreshToken) {
		return sessions.findByRefreshTokenHash(hash(refreshToken));
	}

	/**
	 * Token lạ hoặc phiên đã thu hồi thì không làm gì, và không cho bên gọi biết điều đó.
	 * <p>
	 * Tìm sid trước rồi thu hồi theo sid: nếu refresh chen vào giữa và đổi hash thì phiên vẫn bị thu hồi.
	 */
	@Transactional
	void revoke(String refreshToken) {
		findByRefreshToken(refreshToken).ifPresent(session -> sessions.revokeById(session.getId(), Instant.now()));
	}

	@Transactional
	void revokeById(String sid) {
		sessions.revokeById(sid, Instant.now());
	}

	/** @return false nếu token cũ đã bị xoay, hoặc phiên vừa bị thu hồi hay hết hạn */
	@Transactional
	boolean rotate(String oldRefreshToken, String newRefreshToken, Instant now) {
		return sessions.rotate(hash(oldRefreshToken), hash(newRefreshToken), now) == 1;
	}

	/** Token là 256 bit ngẫu nhiên nên SHA-256 là đủ, không cần Argon2 như mật khẩu. */
	private static String hash(String token) {
		try {
			byte[] digest = MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8));
			return HexFormat.of().formatHex(digest);
		}
		catch (NoSuchAlgorithmException ex) {
			throw new IllegalStateException("SHA-256 is not available", ex);
		}
	}
}
