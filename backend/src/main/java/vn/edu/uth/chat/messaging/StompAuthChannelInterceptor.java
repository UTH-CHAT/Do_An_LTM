package vn.edu.uth.chat.messaging;

import java.time.Instant;
import java.util.List;
import java.util.Map;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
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

import vn.edu.uth.chat.auth.AuthSessionService;
import vn.edu.uth.chat.auth.AuthSessionService.SessionStatus;
import vn.edu.uth.chat.common.error.ApiException;
import vn.edu.uth.chat.common.error.ErrorCode;
import vn.edu.uth.chat.user.CurrentUserResponse;
import vn.edu.uth.chat.user.UserService;

/**
 * Xác thực và phân quyền trên kênh inbound STOMP:
 * <ul>
 * <li>{@code CONNECT}: kiểm header {@code Authorization: Bearer <accessToken>}, phiên đăng nhập và trạng thái tài khoản;
 * gỡ header {@code Authorization} ngay sau khi đọc để không bao giờ rò token vào log.</li>
 * <li>{@code SUBSCRIBE}: chỉ cho phép {@code /user/queue/realtime}.</li>
 * <li>{@code SEND}: kiểm hạn JWT, trạng thái phiên đăng nhập, trạng thái tài khoản và chỉ cho phép hai đích tuần 2.</li>
 * </ul>
 */
@Component
class StompAuthChannelInterceptor implements ChannelInterceptor {

	/** Khớp mã lỗi nội bộ trong {@code vn.edu.uth.chat.auth.JwtConfig}. */
	static final String JWT_EXPIRED_ERROR = "access_token_expired";

	/** Khớp mã lỗi nội bộ trong {@code vn.edu.uth.chat.auth.JwtConfig}. */
	static final String JWT_REVOKED_ERROR = "session_revoked";

	/** Khớp tên claim {@code sid} trong {@code vn.edu.uth.chat.auth.AccessTokenService}. */
	static final String SESSION_ID_CLAIM = "sid";

	static final String ALLOWED_SUBSCRIBE_DESTINATION = "/user/queue/realtime";

	private static final String BEARER_PREFIX = "Bearer ";

	private static final String TEMPORARY_FAILURE_MESSAGE = "Hệ thống tạm thời gặp lỗi. Vui lòng thử lại.";

	private static final String SESSION_REVOKED_MESSAGE = "Phiên đăng nhập đã bị thu hồi. Vui lòng đăng nhập lại.";

	private static final int MAX_CAUSE_DEPTH = 4;

	private static final Logger log = LoggerFactory.getLogger(StompAuthChannelInterceptor.class);

	private final JwtDecoder jwtDecoder;

	private final UserService users;

	private final AuthSessionService authSessions;

	private final WebSocketSessionRegistry sessions;

	StompAuthChannelInterceptor(JwtDecoder jwtDecoder, UserService users, AuthSessionService authSessions,
			WebSocketSessionRegistry sessions) {
		this.jwtDecoder = jwtDecoder;
		this.users = users;
		this.authSessions = authSessions;
		this.sessions = sessions;
	}

	@Override
	public Message<?> preSend(Message<?> message, MessageChannel channel) {
		StompHeaderAccessor accessor = MessageHeaderAccessor.getAccessor(message, StompHeaderAccessor.class);
		if (accessor == null || accessor.getCommand() == null) {
			return message;
		}
		StompCommand command = accessor.getCommand();
		try {
			switch (command) {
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
				sessions.closeAfter(accessor.getSessionId(), ex.getErrorCode(), WebSocketSessionRegistry.CLOSE_GRACE_DELAY);
			}
			return null;
		}
		catch (RuntimeException ex) {
			// Không để ngoại lệ thoát khỏi preSend: ExecutorSubscribableChannel sẽ bọc trong MessageDeliveryException
			// kèm nội dung message (chứa Authorization Bearer token) và ghi ra log.
			log.error("STOMP {} failed unexpectedly (sessionId={}, cause={})", command, accessor.getSessionId(),
					describeExceptionTypes(ex));
			sessions.sendStompError(accessor.getSessionId(), RealtimeErrorCode.TEMPORARY_FAILURE.name(),
					TEMPORARY_FAILURE_MESSAGE);
			sessions.closeAfter(accessor.getSessionId(), RealtimeErrorCode.TEMPORARY_FAILURE.name(),
					WebSocketSessionRegistry.CLOSE_GRACE_DELAY);
			return null;
		}
		finally {
			if (command == StompCommand.CONNECT) {
				stripAuthorizationHeaders(accessor);
			}
		}
		return message;
	}

	private void handleConnect(StompHeaderAccessor accessor) {
		String token = extractBearerToken(accessor);
		stripAuthorizationHeaders(accessor);
		if (token == null) {
			throw new StompAuthException(ErrorCode.AUTH_TOKEN_INVALID.name(), "Thiếu hoặc sai header Authorization.",
					true);
		}
		Jwt jwt;
		try {
			jwt = jwtDecoder.decode(token);
		}
		catch (JwtValidationException ex) {
			if (hasOnlyError(ex, JWT_EXPIRED_ERROR)) {
				throw new StompAuthException(ErrorCode.ACCESS_TOKEN_EXPIRED.name(), "Phiên đăng nhập đã hết hạn.",
						true);
			}
			if (hasOnlyError(ex, JWT_REVOKED_ERROR)) {
				throw new StompAuthException(ErrorCode.SESSION_REVOKED.name(), SESSION_REVOKED_MESSAGE, true);
			}
			throw new StompAuthException(ErrorCode.AUTH_TOKEN_INVALID.name(), "Token xác thực không hợp lệ.", true);
		}
		catch (JwtException ex) {
			throw new StompAuthException(ErrorCode.AUTH_TOKEN_INVALID.name(), "Token xác thực không hợp lệ.", true);
		}

		String authSessionId = jwt.getClaimAsString(SESSION_ID_CLAIM);
		if (authSessionId == null || authSessionId.isBlank()) {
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
		accessor.setUser(new StompUserPrincipal(userId, authSessionId, jwt.getExpiresAt()));
		if (accessor.getSessionId() != null) {
			sessions.markConnected(accessor.getSessionId(), userId, authSessionId, jwt.getExpiresAt());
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
				&& !RealtimeController.MESSAGES_DESTINATION.equals(destination)
				&& !RealtimeController.RECEIPTS_DESTINATION.equals(destination)) {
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
		SessionStatus status = authSessions.checkStatus(principal.getAuthSessionId());
		if (status == SessionStatus.REVOKED) {
			throw new StompAuthException(ErrorCode.SESSION_REVOKED.name(), SESSION_REVOKED_MESSAGE, true);
		}
		if (status == SessionStatus.EXPIRED) {
			throw new StompAuthException(ErrorCode.ACCESS_TOKEN_EXPIRED.name(), "Phiên đăng nhập đã hết hạn.", true);
		}
		if (status != SessionStatus.ACTIVE) {
			throw new StompAuthException(ErrorCode.AUTH_TOKEN_INVALID.name(), "Token xác thực không hợp lệ.", true);
		}
		try {
			users.getCurrentUser(principal.getName());
		}
		catch (ApiException ex) {
			throw new StompAuthException(ex.getCode().name(), ex.getMessage(), true);
		}
	}

	private static boolean hasOnlyError(JwtValidationException ex, String errorCode) {
		return !ex.getErrors().isEmpty()
				&& ex.getErrors().stream().allMatch(error -> errorCode.equals(error.getErrorCode()));
	}

	private static void stripAuthorizationHeaders(StompHeaderAccessor accessor) {
		if (!accessor.isMutable()) {
			return;
		}
		Map<String, List<String>> nativeHeaders = accessor.toNativeHeaderMap();
		if (nativeHeaders == null || nativeHeaders.isEmpty()) {
			return;
		}
		List<String> keysToRemove = nativeHeaders.keySet()
			.stream()
			.filter(name -> "authorization".equalsIgnoreCase(name))
			.toList();
		for (String key : keysToRemove) {
			accessor.removeNativeHeader(key);
		}
	}

	private static String describeExceptionTypes(Throwable ex) {
		StringBuilder builder = new StringBuilder();
		Throwable current = ex;
		for (int depth = 0; current != null && depth < MAX_CAUSE_DEPTH; depth++) {
			if (depth > 0) {
				builder.append(" -> ");
			}
			builder.append(current.getClass().getSimpleName());
			current = current.getCause();
		}
		return builder.toString();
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
