package vn.edu.uth.chat.auth;

import java.security.SecureRandom;
import java.util.Base64;

import org.springframework.stereotype.Component;

/**
 * Sinh refresh token ngẫu nhiên 256 bit.
 * <p>
 * HẠN CHẾ: token chưa được lưu ở đâu nên chưa dùng để làm mới phiên được. W2-BE-07 sẽ thêm bảng lưu
 * và API refresh/logout. Xem backend/README.md.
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
