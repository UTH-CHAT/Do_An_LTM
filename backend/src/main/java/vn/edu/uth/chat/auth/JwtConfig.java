package vn.edu.uth.chat.auth;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Optional;

import javax.crypto.SecretKey;
import javax.crypto.spec.SecretKeySpec;

import com.nimbusds.jose.jwk.source.ImmutableSecret;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.oauth2.core.OAuth2Error;
import org.springframework.security.oauth2.core.OAuth2TokenValidatorResult;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;
import org.springframework.security.oauth2.server.resource.web.BearerTokenResolver;
import org.springframework.security.oauth2.server.resource.web.DefaultBearerTokenResolver;
import org.springframework.security.web.servlet.util.matcher.PathPatternRequestMatcher;

import vn.edu.uth.chat.common.config.AppSecurityProperties;

/** Công cụ ký và kiểm JWT bằng HS256 với khóa {@code JWT_SECRET}. */
@Configuration
class JwtConfig {

	/** Mã lỗi nội bộ, để {@link JwtAuthenticationEntryPoint} phân biệt token hết hạn với token sai. */
	static final String EXPIRED = "access_token_expired";

	/** Mã lỗi nội bộ: token còn hạn nhưng phiên đã đăng xuất. */
	static final String REVOKED = "session_revoked";

	@Bean
	JwtEncoder jwtEncoder(AppSecurityProperties props) {
		return new NimbusJwtEncoder(new ImmutableSecret<>(key(props)));
	}

	/**
	 * Kiểm chữ ký, rồi hạn, cuối cùng mới tra phiên trong DB. Token giả vì vậy không bao giờ được báo là
	 * "hết hạn" và không gây truy vấn DB. REST và STOMP CONNECT cùng dùng decoder này.
	 */
	@Bean
	JwtDecoder jwtDecoder(AppSecurityProperties props, AuthSessionService sessions) {
		NimbusJwtDecoder decoder = NimbusJwtDecoder.withSecretKey(key(props)).macAlgorithm(MacAlgorithm.HS256).build();
		decoder.setJwtValidator(jwt -> {
			OAuth2TokenValidatorResult expiry = validateExpiry(jwt);
			return expiry.hasErrors() ? expiry : validateSession(jwt, sessions);
		});
		return decoder;
	}

	/**
	 * Đọc header Authorization, trừ ở login, refresh và logout. Login không dùng Bearer token, controller tự từ
	 * chối bằng 400. Bearer ở refresh và logout là refresh token, không phải JWT, nên controller tự đọc.
	 */
	@Bean
	BearerTokenResolver bearerTokenResolver() {
		DefaultBearerTokenResolver resolver = new DefaultBearerTokenResolver();
		PathPatternRequestMatcher login = PathPatternRequestMatcher.withDefaults()
			.matcher(HttpMethod.POST, AuthController.LOGIN_PATH);
		PathPatternRequestMatcher refresh = PathPatternRequestMatcher.withDefaults()
			.matcher(HttpMethod.POST, AuthController.REFRESH_PATH);
		PathPatternRequestMatcher logout = PathPatternRequestMatcher.withDefaults()
			.matcher(HttpMethod.POST, AuthController.LOGOUT_PATH);
		return request -> login.matches(request) || refresh.matches(request) || logout.matches(request) ? null
				: resolver.resolve(request);
	}

	private static OAuth2TokenValidatorResult validateExpiry(Jwt jwt) {
		Instant expiresAt = jwt.getExpiresAt();
		if (expiresAt == null) {
			return failure("invalid_token", "Missing exp");
		}
		// Không cho thêm thời gian dung sai: cùng một server vừa cấp vừa kiểm.
		return Instant.now().isBefore(expiresAt) ? OAuth2TokenValidatorResult.success()
				: failure(EXPIRED, "Expired");
	}

	/** Phiên dùng được khi có thật, chưa đăng xuất và chưa quá hạn 7 ngày. */
	private static OAuth2TokenValidatorResult validateSession(Jwt jwt, AuthSessionService sessions) {
		String sid = jwt.getClaimAsString(AccessTokenService.SESSION_ID_CLAIM);
		Optional<AuthSession> session = sid == null ? Optional.empty() : sessions.find(sid);
		if (session.isEmpty()) {
			return failure("invalid_token", "Unknown session");
		}
		if (session.get().isRevoked()) {
			return failure(REVOKED, "Session revoked");
		}
		return session.get().isExpired(Instant.now()) ? failure(EXPIRED, "Session expired")
				: OAuth2TokenValidatorResult.success();
	}

	private static OAuth2TokenValidatorResult failure(String code, String description) {
		return OAuth2TokenValidatorResult.failure(new OAuth2Error(code, description, null));
	}

	private static SecretKey key(AppSecurityProperties props) {
		return new SecretKeySpec(props.jwtSecret().getBytes(StandardCharsets.UTF_8), "HmacSHA256");
	}
}
