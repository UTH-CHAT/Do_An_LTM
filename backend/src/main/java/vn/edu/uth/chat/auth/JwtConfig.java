package vn.edu.uth.chat.auth;

import java.nio.charset.StandardCharsets;
import java.time.Instant;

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

	@Bean
	JwtEncoder jwtEncoder(AppSecurityProperties props) {
		return new NimbusJwtEncoder(new ImmutableSecret<>(key(props)));
	}

	/** Kiểm chữ ký trước, đúng rồi mới xét hạn. Token giả vì vậy không bao giờ được báo là "hết hạn". */
	@Bean
	JwtDecoder jwtDecoder(AppSecurityProperties props) {
		NimbusJwtDecoder decoder = NimbusJwtDecoder.withSecretKey(key(props)).macAlgorithm(MacAlgorithm.HS256).build();
		decoder.setJwtValidator(JwtConfig::validateExpiry);
		return decoder;
	}

	/** Đọc header Authorization, trừ ở login: login không dùng Bearer token, controller tự từ chối bằng 400. */
	@Bean
	BearerTokenResolver bearerTokenResolver() {
		DefaultBearerTokenResolver resolver = new DefaultBearerTokenResolver();
		PathPatternRequestMatcher login = PathPatternRequestMatcher.withDefaults()
			.matcher(HttpMethod.POST, AuthController.LOGIN_PATH);
		return request -> login.matches(request) ? null : resolver.resolve(request);
	}

	private static OAuth2TokenValidatorResult validateExpiry(Jwt jwt) {
		Instant expiresAt = jwt.getExpiresAt();
		if (expiresAt == null) {
			return OAuth2TokenValidatorResult.failure(new OAuth2Error("invalid_token", "Missing exp", null));
		}
		// Không cho thêm thời gian dung sai: cùng một server vừa cấp vừa kiểm.
		return Instant.now().isBefore(expiresAt) ? OAuth2TokenValidatorResult.success()
				: OAuth2TokenValidatorResult.failure(new OAuth2Error(EXPIRED, "Expired", null));
	}

	private static SecretKey key(AppSecurityProperties props) {
		return new SecretKeySpec(props.jwtSecret().getBytes(StandardCharsets.UTF_8), "HmacSHA256");
	}
}
