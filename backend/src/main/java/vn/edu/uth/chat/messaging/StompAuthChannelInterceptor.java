package vn.edu.uth.chat.messaging;

import java.time.Instant;
import java.util.List;

import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.ChannelInterceptor;
import org.springframework.messaging.support.MessageHeaderAccessor;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtException;
import org.springframework.security.oauth2.jwt.JwtValidationException;
import org.springframework.stereotype.Component;

import vn.edu.uth.chat.common.error.ApiException;
import vn.edu.uth.chat.common.error.ErrorCode;
import vn.edu.uth.chat.user.CurrentUserResponse;
import vn.edu.uth.chat.user.UserService;

/**
 * Xác thực và phân quyền trên kênh inbound STOMP:
 * <ul>
 * <li>{@code CONNECT}: kiểm header {@code Authorization: Bearer <accessToken>} và trạng thái tài khoản.</li>
 * <li>{@code SUBSCRIBE}: chỉ cho phép {@code /user/queue/realtime}.</li>
 * <li>{@code SEND}: kiểm hạn JWT, trạng thái tài khoản và chỉ cho phép hai đích tuần 2.</li>
 * </ul>
 */
@Component
class StompAuthChannelInterceptor implements ChannelInterceptor {

	/** Khớp mã lỗi nội bộ trong {@code vn.edu.uth.chat.auth.JwtConfig}. */
	static final String JWT_EXPIRED_ERROR = "access_token_expired";

	static final String ALLOWED_SUBSCRIBE_DESTINATION = "/user/queue/realtime";

	private static final String BEARER_PREFIX = "Bearer ";

	private final JwtDecoder jwtDecoder;

	private final UserService users;

	private final WebSocketSessionRegistry sessions;

	StompAuthChannelInterceptor(JwtDecoder jwtDecoder, UserService users, WebSocketSessionRegistry sessions) {
		this.jwtDecoder = jwtDecoder;
		this.users = users;
		this.sessions = sessions;
	}

	@Override
	public Message<?> preSend(Message<?> message, MessageChannel channel) {
		StompHeaderAccessor accessor = MessageHeaderAccessor.getAccessor(message, StompHeaderAccessor.class);
		if (accessor == null || accessor.getCommand() == null) {
			return message;
		}
		try {
			switch (accessor.getCommand()) {
				case CONNECT -> handleConnect(accessor);
				case SUBSCRIBE -> handleSubscribe(accessor);
				case SEND -> handleSend(accessor);
				default -> {
				}
			}
		}
		catch (StompAuthException ex) {
			sessions.sendStompError(accessor.getSessionId(), ex.getErrorCode(), ex.getMessage());
			if (ex.shouldCloseSession()) {
				sessions.closeAfter(accessor.getSessionId(), ex.getErrorCode(), java.time.Duration.ofMillis(250));
			}
			return null;
		}
		return message;
	}

	private void handleConnect(StompHeaderAccessor accessor) {
		String token = extractBearerToken(accessor);
		if (token == null) {
			throw new StompAuthException(ErrorCode.AUTH_TOKEN_INVALID.name(), "Thiếu hoặc sai header Authorization.",
					true);
		}
		Jwt jwt;
		try {
			jwt = jwtDecoder.decode(token);
		}
		catch (JwtValidationException ex) {
			boolean expired = ex.getErrors()
				.stream()
				.allMatch(error -> JWT_EXPIRED_ERROR.equals(error.getErrorCode()));
			String code = expired ? ErrorCode.ACCESS_TOKEN_EXPIRED.name() : ErrorCode.AUTH_TOKEN_INVALID.name();
			String msg = expired ? "Phiên đăng nhập đã hết hạn." : "Token xác thực không hợp lệ.";
			throw new StompAuthException(code, msg, true);
		}
		catch (JwtException ex) {
			throw new StompAuthException(ErrorCode.AUTH_TOKEN_INVALID.name(), "Token xác thực không hợp lệ.", true);
		}

		CurrentUserResponse currentUser;
		try {
			currentUser = users.getCurrentUser(jwt.getSubject());
		}
		catch (ApiException ex) {
			throw new StompAuthException(ex.getCode().name(), ex.getMessage(), true);
		}

		Long userId = Long.valueOf(currentUser.id());
		accessor.setUser(new StompUserPrincipal(userId, jwt.getExpiresAt()));
		if (accessor.getSessionId() != null) {
			sessions.markConnected(accessor.getSessionId(), userId, jwt.getExpiresAt());
		}
	}

	private void handleSubscribe(StompHeaderAccessor accessor) {
		requireActivePrincipal(accessor);
		String destination = accessor.getDestination();
		if (!ALLOWED_SUBSCRIBE_DESTINATION.equals(destination)) {
			throw new StompAuthException(ErrorCode.ACCESS_DENIED.name(),
					"Chỉ được phép đăng ký kênh cá nhân /user/queue/realtime.", false);
		}
	}

	private void handleSend(StompHeaderAccessor accessor) {
		requireActivePrincipal(accessor);
		String destination = accessor.getDestination();
		if (!RealtimeController.PING_DESTINATION.equals(destination)
				&& !RealtimeController.MESSAGES_DESTINATION.equals(destination)) {
			throw new StompAuthException(ErrorCode.ACCESS_DENIED.name(),
					"Đích gửi không được phép.", false);
		}
	}

	private void requireActivePrincipal(StompHeaderAccessor accessor) {
		if (!(accessor.getUser() instanceof StompUserPrincipal principal)) {
			throw new StompAuthException(ErrorCode.AUTH_TOKEN_INVALID.name(), "Chưa xác thực kết nối.", true);
		}
		if (principal.isExpired(Instant.now())) {
			throw new StompAuthException(ErrorCode.ACCESS_TOKEN_EXPIRED.name(), "Phiên đăng nhập đã hết hạn.", true);
		}
		try {
			users.getCurrentUser(principal.getName());
		}
		catch (ApiException ex) {
			throw new StompAuthException(ex.getCode().name(), ex.getMessage(), true);
		}
	}

	private static String extractBearerToken(StompHeaderAccessor accessor) {
		List<String> values = accessor.getNativeHeader("Authorization");
		if (values == null || values.isEmpty()) {
			return null;
		}
		String header = values.getFirst();
		if (header == null || !header.startsWith(BEARER_PREFIX)) {
			return null;
		}
		String token = header.substring(BEARER_PREFIX.length()).trim();
		return token.isEmpty() || token.contains(" ") ? null : token;
	}
}
