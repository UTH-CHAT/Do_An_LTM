package vn.edu.uth.chat.messaging;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.servlet.util.matcher.PathPatternRequestMatcher;

/**
 * Chuỗi filter riêng cho handshake WebSocket {@code GET /ws/v1/realtime}, giúp giữ nguyên
 * {@code common/config/SecurityConfig.java}. Xác thực JWT được thực hiện tại frame STOMP {@code CONNECT}
 * bởi {@link StompAuthChannelInterceptor}, không đưa token vào HTTP header handshake hay URL.
 */
@Configuration
class WebSocketSecurityConfig {

	@Bean
	@Order(1)
	SecurityFilterChain webSocketHandshakeSecurityFilterChain(HttpSecurity http) throws Exception {
		PathPatternRequestMatcher handshake = PathPatternRequestMatcher.withDefaults()
			.matcher(HttpMethod.GET, WebSocketConfig.ENDPOINT);
		http.securityMatcher(handshake)
			.csrf(AbstractHttpConfigurer::disable)
			.sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
			.formLogin(AbstractHttpConfigurer::disable)
			.httpBasic(AbstractHttpConfigurer::disable)
			.logout(AbstractHttpConfigurer::disable)
			.requestCache(AbstractHttpConfigurer::disable)
			.authorizeHttpRequests(auth -> auth.anyRequest().permitAll());
		return http.build();
	}
}
