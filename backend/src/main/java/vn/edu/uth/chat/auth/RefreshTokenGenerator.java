package vn.edu.uth.chat.auth;

import java.security.SecureRandom;
import java.util.Base64;

import org.springframework.stereotype.Component;

/**
 * Sinh refresh token ngẫu nhiên 256 bit.
 * <p>
 * Server chỉ lưu hash của token (xem {@link AuthSessionService}). Token dùng một lần để làm mới phiên,
 * hoặc để đăng xuất. Xem backend/README.md.
 */
@Component
class RefreshTokenGenerator {

	private final SecureRandom random = new SecureRandom();

	String generate() {
		byte[] bytes = new byte[32];
		random.nextBytes(bytes);
		return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
	}
}
