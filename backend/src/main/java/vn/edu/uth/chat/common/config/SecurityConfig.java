package vn.edu.uth.chat.common.config;

import java.util.List;

import jakarta.servlet.DispatcherType;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.argon2.Argon2PasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.server.resource.web.BearerTokenResolver;
import org.springframework.security.web.AuthenticationEntryPoint;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import vn.edu.uth.chat.common.error.ApiErrorWriter;
import vn.edu.uth.chat.common.error.ErrorCode;

/**
 * Cấu hình Spring Security chung.
 * <ul>
 * <li>Mặc định chặn tất cả. Chỉ mở {@code /actuator/health}, {@code POST /api/v1/auth/login},
 * {@code POST /api/v1/auth/refresh} và {@code POST /api/v1/auth/logout}; Swagger UI chỉ mở khi
 * {@code app.security.public-api-docs=true} (profile dev).</li>
 * <li>Không dùng session (STATELESS), không form login, không HTTP Basic.</li>
 * <li>401 trả {@code AUTH_TOKEN_INVALID}, {@code ACCESS_TOKEN_EXPIRED} hoặc {@code SESSION_REVOKED}, 403 trả {@code ACCESS_DENIED}, đúng định dạng ApiError.</li>
 * </ul>
 * Access token được kiểm bằng các bean của module auth: JwtDecoder, BearerTokenResolver, AuthenticationEntryPoint.
 */
@Configuration
public class SecurityConfig {

	private static final String[] API_DOCS_PATHS = { "/swagger-ui.html", "/swagger-ui/**", "/v3/api-docs",
			"/v3/api-docs/**" };

	@Bean
	SecurityFilterChain securityFilterChain(HttpSecurity http, AppSecurityProperties props, ApiErrorWriter errorWriter,
			JwtDecoder jwtDecoder, BearerTokenResolver bearerTokenResolver,
			AuthenticationEntryPoint authenticationEntryPoint) throws Exception {
		http
			// API stateless bằng Bearer token, không dùng cookie phiên nên tắt CSRF token.
			// Riêng refresh và logout qua cookie Web: module auth kiểm Origin theo contract (ORIGIN_NOT_ALLOWED).
			.csrf(AbstractHttpConfigurer::disable)
			.cors(cors -> cors.configurationSource(corsConfigurationSource(props)))
			.sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
			.formLogin(AbstractHttpConfigurer::disable)
			.httpBasic(AbstractHttpConfigurer::disable)
			.logout(AbstractHttpConfigurer::disable)
			.requestCache(AbstractHttpConfigurer::disable)
			.authorizeHttpRequests(auth -> {
				// Error dispatch đã được ghi bằng ApiErrorController, không chặn lần nữa.
				auth.dispatcherTypeMatchers(DispatcherType.ERROR).permitAll();
				auth.requestMatchers("/actuator/health", "/actuator/health/**").permitAll();
				auth.requestMatchers(HttpMethod.POST, "/api/v1/auth/login", "/api/v1/auth/refresh",
						"/api/v1/auth/logout").permitAll();
				if (props.publicApiDocs()) {
					auth.requestMatchers(API_DOCS_PATHS).permitAll();
				}
				auth.anyRequest().authenticated();
			})
			.oauth2ResourceServer(server -> server.bearerTokenResolver(bearerTokenResolver)
				.authenticationEntryPoint(authenticationEntryPoint)
				.jwt(jwt -> jwt.decoder(jwtDecoder)))
			.exceptionHandling(ex -> ex
				.authenticationEntryPoint(authenticationEntryPoint)
				.accessDeniedHandler((request, response, e) -> errorWriter.write(request, response, 403,
						ErrorCode.ACCESS_DENIED, "Bạn không có quyền thực hiện yêu cầu này.")));
		return http.build();
	}

	/**
	 * Argon2id theo SEC-02 và API Contract v0.4. Tham số theo khuyến nghị OWASP:
	 * bộ nhớ 19 MiB, 2 vòng lặp, song song 1, salt 16 byte, hash 32 byte.
	 */
	@Bean
	PasswordEncoder passwordEncoder() {
		return new Argon2PasswordEncoder(16, 32, 1, 19 * 1024, 2);
	}

	private CorsConfigurationSource corsConfigurationSource(AppSecurityProperties props) {
		UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
		if (props.corsAllowedOrigins().isEmpty()) {
			return source; // Không khai báo origin nào: trình duyệt khác origin bị từ chối.
		}
		CorsConfiguration config = new CorsConfiguration();
		config.setAllowedOrigins(props.corsAllowedOrigins());
		config.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
		config.setAllowedHeaders(List.of("Authorization", "Content-Type", "X-Auth-Client"));
		config.setExposedHeaders(List.of("X-Request-Id", "Retry-After", "WWW-Authenticate"));
		// Cần cho cookie refresh __Host-uth_refresh của kênh Web.
		config.setAllowCredentials(true);
		config.setMaxAge(3600L);
		source.registerCorsConfiguration("/**", config);
		return source;
	}
}
