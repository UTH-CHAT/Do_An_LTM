package vn.edu.uth.chat.auth;

import java.security.SecureRandom;
import java.util.Base64;

import org.springframework.stereotype.Component;

/**
 * Sinh refresh token ngẫu nhiên 256 bit.
 * <p>
 * Server chỉ lưu hash của token (xem {@link AuthSessionService}). Token hiện dùng để đăng xuất, chưa có API
 * refresh để làm mới phiên. Xem backend/README.md.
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
