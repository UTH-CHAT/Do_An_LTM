package vn.edu.uth.chat.auth;

import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Optional;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

import vn.edu.uth.chat.common.error.ApiException;
import vn.edu.uth.chat.common.error.ErrorCode;
import vn.edu.uth.chat.user.CurrentUserResponse;
import vn.edu.uth.chat.user.User;
import vn.edu.uth.chat.user.UserService;

/** Nghiệp vụ đăng nhập (kiểm tài khoản, mật khẩu, lưu phiên, cấp token) và làm mới phiên. */
@Service
class AuthService {

	/** Contract: phiên tối đa 7 ngày tính từ lúc đăng nhập. */
	static final Duration SESSION_LIFETIME = Duration.ofDays(7);

	/** Kết quả refresh, kèm thông tin để controller đặt hạn cho cookie Web. */
	record RefreshResult(RefreshResponse response, boolean rememberMe, Duration sessionRemaining) {
	}

	private final UserService userService;

	private final PasswordEncoder passwordEncoder;

	private final AccessTokenService accessTokens;

	private final RefreshTokenGenerator refreshTokens;

	private final AuthSessionService sessions;

	/** Hash giả để so khi tài khoản không tồn tại, giúp thời gian xử lý tương đương. */
	private final String dummyHash;

	AuthService(UserService userService, PasswordEncoder passwordEncoder, AccessTokenService accessTokens,
			RefreshTokenGenerator refreshTokens, AuthSessionService sessions) {
		this.userService = userService;
		this.passwordEncoder = passwordEncoder;
		this.accessTokens = accessTokens;
		this.refreshTokens = refreshTokens;
		this.sessions = sessions;
		this.dummyHash = passwordEncoder.encode(UUID.randomUUID().toString());
	}

	LoginResponse login(LoginRequest request) {
		Optional<User> found = userService.findByUsername(request.identifier().strip());

		// Luôn kiểm mật khẩu đúng một lần, kể cả khi không có tài khoản hoặc tài khoản bị khóa.
		// Không return sớm ở trên: phản hồi nhanh hơn sẽ làm lộ tài khoản nào tồn tại.
		String hash = found.map(User::getPasswordHash).orElse(dummyHash);
		boolean passwordMatches = passwordEncoder.matches(request.password(), hash);

		User user = found.filter(candidate -> passwordMatches && candidate.isActive())
			.orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, ErrorCode.INVALID_CREDENTIALS,
					"Thông tin đăng nhập không hợp lệ."));

		Instant now = Instant.now().truncatedTo(ChronoUnit.SECONDS);
		Instant sessionExpiresAt = now.plus(SESSION_LIFETIME);
		String refreshToken = refreshTokens.generate();
		// Transaction chỉ mở ở đây, sau Argon2, để không giữ kết nối DB lúc băm. Lưu lỗi thì không trả token nào.
		String sid = sessions.create(user.getId(), refreshToken, request.rememberMe(), sessionExpiresAt);
		return new LoginResponse(accessTokens.issue(user.getId(), sid, now, now.plus(AccessTokenService.LIFETIME)), "Bearer",
				AccessTokenService.LIFETIME.toSeconds(), refreshToken, CurrentUserResponse.from(user), sessionExpiresAt,
				"standard");
	}

	/**
	 * Đổi refresh token cũ lấy cặp token mới. Giữ nguyên sid và hạn của phiên.
	 * <p>
	 * Không đặt {@code @Transactional} ở đây: việc thu hồi phiên của tài khoản bị khóa phải commit xong trước khi
	 * ném lỗi, nếu không sẽ bị rollback.
	 */
	RefreshResult refresh(String refreshToken) {
		// Lấy giờ đúng một lần cho cả ba bước kiểm hạn, ký và xoay, để không lệch nhau khi phiên sắp hết hạn.
		Instant now = Instant.now();
		// Phiên còn dưới 1 giây coi như hết hạn, vì contract cần expiresIn từ 1 trở lên.
		AuthSession session = sessions.findByRefreshToken(refreshToken)
			.filter(found -> !found.isRevoked() && !found.getExpiresAt().isBefore(now.plusSeconds(1)))
			.orElseThrow(AuthService::invalidRefreshToken);
		if (!userService.isActive(session.getUserId())) {
			sessions.revokeById(session.getId());
			throw invalidRefreshToken();
		}

		Instant issuedAt = now.truncatedTo(ChronoUnit.SECONDS);
		Instant sessionExpiresAt = session.getExpiresAt();
		Instant accessExpiresAt = issuedAt.plus(AccessTokenService.LIFETIME);
		if (accessExpiresAt.isAfter(sessionExpiresAt)) {
			accessExpiresAt = sessionExpiresAt;
		}
		// Ký trước, xoay sau: nếu ký lỗi thì client vẫn còn refresh token cũ để thử lại.
		String accessToken = accessTokens.issue(session.getUserId(), session.getId(), issuedAt, accessExpiresAt);
		String newRefreshToken = refreshTokens.generate();
		if (!sessions.rotate(refreshToken, newRefreshToken, now)) {
			throw invalidRefreshToken();
		}

		RefreshResponse response = new RefreshResponse(accessToken, "Bearer",
				Duration.between(issuedAt, accessExpiresAt).toSeconds(), newRefreshToken, sessionExpiresAt, "standard");
		return new RefreshResult(response, session.isRememberMe(), Duration.between(issuedAt, sessionExpiresAt));
	}

	/** Mọi lý do đều trả cùng một lỗi, để không lộ token sai, đã dùng hay tài khoản bị khóa. */
	static ApiException invalidRefreshToken() {
		return new ApiException(HttpStatus.UNAUTHORIZED, ErrorCode.REFRESH_TOKEN_INVALID,
				"Thông tin làm mới phiên không hợp lệ hoặc đã hết hạn.");
	}
}
