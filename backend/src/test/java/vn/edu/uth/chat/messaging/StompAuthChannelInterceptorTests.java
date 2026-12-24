package vn.edu.uth.chat.messaging;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.clearInvocations;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Instant;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.MessageBuilder;
import org.springframework.security.oauth2.core.OAuth2Error;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtException;
import org.springframework.security.oauth2.jwt.JwtValidationException;

import vn.edu.uth.chat.common.error.ApiException;
import vn.edu.uth.chat.common.error.ErrorCode;
import vn.edu.uth.chat.user.CurrentUserResponse;
import vn.edu.uth.chat.user.UserService;

class StompAuthChannelInterceptorTests {

	private final JwtDecoder jwtDecoder = mock(JwtDecoder.class);

	private final UserService users = mock(UserService.class);

	private final WebSocketSessionRegistry sessions = mock(WebSocketSessionRegistry.class);

	private final MessageChannel channel = mock(MessageChannel.class);

	private final StompAuthChannelInterceptor interceptor = new StompAuthChannelInterceptor(jwtDecoder, users,
			sessions);

	@Test
	void connectWithValidTokenSetsPrincipalAndCancelsTimeout() {
		Instant exp = Instant.now().plusSeconds(300);
		Jwt jwt = Jwt.withTokenValue("tok")
			.header("alg", "HS256")
			.subject("42")
			.expiresAt(exp)
			.build();
		when(jwtDecoder.decode("tok")).thenReturn(jwt);
		when(users.getCurrentUser("42"))
			.thenReturn(new CurrentUserResponse("42", "0000000001", "Sinh viên A", List.of("STUDENT")));

		StompHeaderAccessor accessor = StompHeaderAccessor.create(StompCommand.CONNECT);
		accessor.setSessionId("s1");
		accessor.setNativeHeader("Authorization", "Bearer tok");
		accessor.setLeaveMutable(true);

		interceptor.preSend(MessageBuilder.createMessage(new byte[0], accessor.getMessageHeaders()), channel);

		assertThat(accessor.getUser()).isInstanceOf(StompUserPrincipal.class);
		StompUserPrincipal principal = (StompUserPrincipal) accessor.getUser();
		assertThat(principal.getName()).isEqualTo("42");
		assertThat(principal.getExpiresAt()).isEqualTo(exp);
		verify(sessions).markConnected("s1", 42L, exp);
	}

	@Test
	void connectRejectsMissingExpiredInvalidAndLockedAccounts() {
		StompHeaderAccessor missing = StompHeaderAccessor.create(StompCommand.CONNECT);
		assertAuthError(missing, "AUTH_TOKEN_INVALID");

		when(jwtDecoder.decode("expired")).thenThrow(new JwtValidationException("expired",
				List.of(new OAuth2Error(StompAuthChannelInterceptor.JWT_EXPIRED_ERROR, "Expired", null))));
		StompHeaderAccessor expired = connectWith("expired");
		assertAuthError(expired, "ACCESS_TOKEN_EXPIRED");

		when(jwtDecoder.decode("bad")).thenThrow(new JwtException("bad signature"));
		assertAuthError(connectWith("bad"), "AUTH_TOKEN_INVALID");

		when(jwtDecoder.decode("locked")).thenReturn(Jwt.withTokenValue("locked")
			.header("alg", "HS256")
			.subject("99")
			.expiresAt(Instant.now().plusSeconds(60))
			.build());
		when(users.getCurrentUser("99"))
			.thenThrow(new ApiException(HttpStatus.FORBIDDEN, ErrorCode.SESSION_UNAVAILABLE, "Locked"));
		assertAuthError(connectWith("locked"), "SESSION_UNAVAILABLE");
	}

	@Test
	void subscribeAllowsOnlyPersonalRealtimeQueue() {
		StompUserPrincipal principal = new StompUserPrincipal(1L, Instant.now().plusSeconds(60));
		when(users.getCurrentUser("1"))
			.thenReturn(new CurrentUserResponse("1", "0000000001", "A", List.of("STUDENT")));

		StompHeaderAccessor ok = StompHeaderAccessor.create(StompCommand.SUBSCRIBE);
		ok.setUser(principal);
		ok.setDestination("/user/queue/realtime");
		interceptor.preSend(MessageBuilder.createMessage(new byte[0], ok.getMessageHeaders()), channel);

		for (String forbidden : List.of("/topic/101", "/queue/realtime", "/user/2/queue/realtime")) {
			StompHeaderAccessor bad = StompHeaderAccessor.create(StompCommand.SUBSCRIBE);
			bad.setUser(principal);
			bad.setDestination(forbidden);
			assertAuthError(bad, "ACCESS_DENIED");
		}
	}

	@Test
	void sendChecksDestinationExpiryAndAccountStatus() {
		StompUserPrincipal valid = new StompUserPrincipal(1L, Instant.now().plusSeconds(60));
		when(users.getCurrentUser("1"))
			.thenReturn(new CurrentUserResponse("1", "0000000001", "A", List.of("STUDENT")));

		for (String allowed : List.of("/app/realtime/ping", "/app/realtime/messages")) {
			StompHeaderAccessor ok = StompHeaderAccessor.create(StompCommand.SEND);
			ok.setUser(valid);
			ok.setDestination(allowed);
			interceptor.preSend(MessageBuilder.createMessage(new byte[0], ok.getMessageHeaders()), channel);
		}

		StompHeaderAccessor forbiddenDest = StompHeaderAccessor.create(StompCommand.SEND);
		forbiddenDest.setUser(valid);
		forbiddenDest.setDestination("/app/other");
		assertAuthError(forbiddenDest, "ACCESS_DENIED");

		StompHeaderAccessor expiredSession = StompHeaderAccessor.create(StompCommand.SEND);
		expiredSession.setUser(new StompUserPrincipal(1L, Instant.now().minusSeconds(1)));
		expiredSession.setDestination("/app/realtime/ping");
		assertAuthError(expiredSession, "ACCESS_TOKEN_EXPIRED");

		when(users.getCurrentUser("2"))
			.thenThrow(new ApiException(HttpStatus.FORBIDDEN, ErrorCode.SESSION_UNAVAILABLE, "Locked"));
		StompHeaderAccessor lockedUser = StompHeaderAccessor.create(StompCommand.SEND);
		lockedUser.setUser(new StompUserPrincipal(2L, Instant.now().plusSeconds(60)));
		lockedUser.setDestination("/app/realtime/messages");
		assertAuthError(lockedUser, "SESSION_UNAVAILABLE");
	}

	private static StompHeaderAccessor connectWith(String token) {
		StompHeaderAccessor accessor = StompHeaderAccessor.create(StompCommand.CONNECT);
		accessor.setNativeHeader("Authorization", "Bearer " + token);
		return accessor;
	}

	private void assertAuthError(StompHeaderAccessor accessor, String expectedCode) {
		Message<byte[]> msg = MessageBuilder.createMessage(new byte[0], accessor.getMessageHeaders());
		clearInvocations(sessions);
		assertThat(interceptor.preSend(msg, channel)).isNull();
		verify(sessions).sendStompError(isNull(), org.mockito.ArgumentMatchers.eq(expectedCode), anyString());
	}
}
