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

/** Nghiệp vụ đăng nhập: kiểm tài khoản, mật khẩu, trạng thái rồi cấp token. */
@Service
class AuthService {

	/** Contract: phiên tối đa 7 ngày tính từ lúc đăng nhập. */
	static final Duration SESSION_LIFETIME = Duration.ofDays(7);

	private final UserService userService;

	private final PasswordEncoder passwordEncoder;

	private final AccessTokenService accessTokens;

	private final RefreshTokenGenerator refreshTokens;

	/** Hash giả để so khi tài khoản không tồn tại, giúp thời gian xử lý tương đương. */
	private final String dummyHash;

	AuthService(UserService userService, PasswordEncoder passwordEncoder, AccessTokenService accessTokens,
			RefreshTokenGenerator refreshTokens) {
		this.userService = userService;
		this.passwordEncoder = passwordEncoder;
		this.accessTokens = accessTokens;
		this.refreshTokens = refreshTokens;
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
		return new LoginResponse(accessTokens.issue(user.getId(), now), "Bearer",
				AccessTokenService.LIFETIME.toSeconds(), refreshTokens.generate(), CurrentUserResponse.from(user),
				now.plus(SESSION_LIFETIME), "standard");
	}
}
