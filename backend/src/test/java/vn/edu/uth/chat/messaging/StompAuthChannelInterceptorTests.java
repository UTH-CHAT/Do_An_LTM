package vn.edu.uth.chat.messaging;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.clearInvocations;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Instant;
import java.util.List;

import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import org.junit.jupiter.api.Test;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataAccessResourceFailureException;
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

import vn.edu.uth.chat.auth.AuthSessionService;
import vn.edu.uth.chat.auth.AuthSessionService.SessionStatus;
import vn.edu.uth.chat.common.error.ApiException;
import vn.edu.uth.chat.common.error.ErrorCode;
import vn.edu.uth.chat.user.CurrentUserResponse;
import vn.edu.uth.chat.user.UserService;

class StompAuthChannelInterceptorTests {

	private final JwtDecoder jwtDecoder = mock(JwtDecoder.class);

	private final UserService users = mock(UserService.class);

	private final AuthSessionService authSessions = mock(AuthSessionService.class);

	private final WebSocketSessionRegistry sessions = mock(WebSocketSessionRegistry.class);

	private final MessageChannel channel = mock(MessageChannel.class);

	private final StompAuthChannelInterceptor interceptor = new StompAuthChannelInterceptor(jwtDecoder, users,
			authSessions, sessions);

	@Test
	void connectWithValidTokenSetsPrincipalStripsAuthorizationAndCancelsTimeout() {
		Instant exp = Instant.now().plusSeconds(300);
		String rawToken = "header.payload.signature-secret-token";
		Jwt jwt = Jwt.withTokenValue(rawToken)
			.header("alg", "HS256")
			.subject("42")
			.claim(StompAuthChannelInterceptor.SESSION_ID_CLAIM, "sid-42")
			.expiresAt(exp)
			.build();
		when(jwtDecoder.decode(rawToken)).thenReturn(jwt);
		when(users.getCurrentUser("42"))
			.thenReturn(new CurrentUserResponse("42", "0000000001", "Sinh viên A", List.of("STUDENT")));

		StompHeaderAccessor accessor = StompHeaderAccessor.create(StompCommand.CONNECT);
		accessor.setSessionId("s1");
		accessor.setNativeHeader("Authorization", "Bearer " + rawToken);
		accessor.setLeaveMutable(true);

		interceptor.preSend(MessageBuilder.createMessage(new byte[0], accessor.getMessageHeaders()), channel);

		assertThat(accessor.getUser()).isInstanceOf(StompUserPrincipal.class);
		StompUserPrincipal principal = (StompUserPrincipal) accessor.getUser();
		assertThat(principal.getName()).isEqualTo("42");
		assertThat(principal.getAuthSessionId()).isEqualTo("sid-42");
		assertThat(principal.getExpiresAt()).isEqualTo(exp);
		assertThat(accessor.getNativeHeader("Authorization")).isNull();
		verify(sessions).markConnected("s1", 42L, "sid-42", exp);
	}

	@Test
	void connectRejectsMissingExpiredRevokedInvalidMissingSidAndLockedAccounts() {
		StompHeaderAccessor missing = StompHeaderAccessor.create(StompCommand.CONNECT);
		assertAuthError(missing, "AUTH_TOKEN_INVALID");

		when(jwtDecoder.decode("expired")).thenThrow(new JwtValidationException("expired",
				List.of(new OAuth2Error(StompAuthChannelInterceptor.JWT_EXPIRED_ERROR, "Expired", null))));
		assertAuthError(connectWith("expired"), "ACCESS_TOKEN_EXPIRED");

		when(jwtDecoder.decode("revoked")).thenThrow(new JwtValidationException("revoked",
				List.of(new OAuth2Error(StompAuthChannelInterceptor.JWT_REVOKED_ERROR, "Session revoked", null))));
		assertAuthError(connectWith("revoked"), "SESSION_REVOKED");

		when(jwtDecoder.decode("mixed-errors")).thenThrow(new JwtValidationException("invalid", List.of(
				new OAuth2Error(StompAuthChannelInterceptor.JWT_EXPIRED_ERROR, "Expired", null),
				new OAuth2Error("invalid_token", "Invalid claim", null))));
		assertAuthError(connectWith("mixed-errors"), "AUTH_TOKEN_INVALID");

		when(jwtDecoder.decode("bad")).thenThrow(new JwtException("bad signature"));
		assertAuthError(connectWith("bad"), "AUTH_TOKEN_INVALID");

		when(jwtDecoder.decode("no-sid")).thenReturn(Jwt.withTokenValue("no-sid")
			.header("alg", "HS256")
			.subject("42")
			.expiresAt(Instant.now().plusSeconds(60))
			.build());
		assertAuthError(connectWith("no-sid"), "AUTH_TOKEN_INVALID");

		when(jwtDecoder.decode("locked")).thenReturn(Jwt.withTokenValue("locked")
			.header("alg", "HS256")
			.subject("99")
			.claim(StompAuthChannelInterceptor.SESSION_ID_CLAIM, "sid-99")
			.expiresAt(Instant.now().plusSeconds(60))
			.build());
		when(users.getCurrentUser("99"))
			.thenThrow(new ApiException(HttpStatus.FORBIDDEN, ErrorCode.SESSION_UNAVAILABLE, "Locked"));
		assertAuthError(connectWith("locked"), "SESSION_UNAVAILABLE");
	}

	@Test
	void connectDbFailureReturnsTemporaryFailureStripsHeaderAndNeverLogsToken() {
		String secretToken = "eyJhbGciOiJIUzI1NiJ9.secret-payload.secret-sig";
		when(jwtDecoder.decode(secretToken))
			.thenThrow(new DataAccessResourceFailureException("DB down while checking " + secretToken));

		Logger logger = (Logger) LoggerFactory.getLogger(StompAuthChannelInterceptor.class);
		ListAppender<ILoggingEvent> appender = new ListAppender<>();
		appender.start();
		logger.addAppender(appender);
		try {
			StompHeaderAccessor accessor = StompHeaderAccessor.create(StompCommand.CONNECT);
			accessor.setSessionId("s-db-err");
			accessor.setNativeHeader("Authorization", "Bearer " + secretToken);
			accessor.setNativeHeader("authorization", "Bearer " + secretToken);
			accessor.setLeaveMutable(true);

			Message<?> result = interceptor
				.preSend(MessageBuilder.createMessage(new byte[0], accessor.getMessageHeaders()), channel);

			assertThat(result).isNull();
			assertThat(accessor.getNativeHeader("Authorization")).isNull();
			assertThat(accessor.getNativeHeader("authorization")).isNull();
			verify(sessions).sendStompError(eq("s-db-err"), eq("TEMPORARY_FAILURE"), anyString());
			verify(sessions).closeAfter(eq("s-db-err"), eq("TEMPORARY_FAILURE"),
					eq(WebSocketSessionRegistry.CLOSE_GRACE_DELAY));
			assertThat(appender.list).isNotEmpty();
			assertThat(appender.list)
				.allSatisfy(event -> {
					assertThat(event.getFormattedMessage()).doesNotContain(secretToken);
					assertThat(event.getFormattedMessage()).doesNotContain("DB down");
					assertThat(event.getThrowableProxy()).isNull();
				});
		}
		finally {
			logger.detachAppender(appender);
			appender.stop();
		}
	}

	@Test
	void connectUserLookupDbFailureReturnsTemporaryFailureWithoutLoggingToken() {
		String secretToken = "eyJhbGciOiJIUzI1NiJ9.user-lookup-secret.sig";
		when(jwtDecoder.decode(secretToken)).thenReturn(Jwt.withTokenValue(secretToken)
			.header("alg", "HS256")
			.subject("42")
			.claim(StompAuthChannelInterceptor.SESSION_ID_CLAIM, "sid-42")
			.expiresAt(Instant.now().plusSeconds(60))
			.build());
		when(users.getCurrentUser("42")).thenThrow(new DataAccessResourceFailureException("connection lost"));

		Logger logger = (Logger) LoggerFactory.getLogger(StompAuthChannelInterceptor.class);
		ListAppender<ILoggingEvent> appender = new ListAppender<>();
		appender.start();
		logger.addAppender(appender);
		try {
			StompHeaderAccessor accessor = connectWith(secretToken);
			accessor.setSessionId("s-user-db");
			Message<?> result = interceptor
				.preSend(MessageBuilder.createMessage(new byte[0], accessor.getMessageHeaders()), channel);

			assertThat(result).isNull();
			verify(sessions).sendStompError(eq("s-user-db"), eq("TEMPORARY_FAILURE"), anyString());
			verify(sessions).closeAfter(eq("s-user-db"), eq("TEMPORARY_FAILURE"),
					eq(WebSocketSessionRegistry.CLOSE_GRACE_DELAY));
			assertThat(appender.list)
				.allSatisfy(event -> assertThat(event.getFormattedMessage()).doesNotContain(secretToken));
		}
		finally {
			logger.detachAppender(appender);
			appender.stop();
		}
	}

	@Test
	void subscribeAllowsOnlyPersonalRealtimeQueue() {
		StompUserPrincipal principal = new StompUserPrincipal(1L, "sid-1", Instant.now().plusSeconds(60));
		when(authSessions.checkStatus("sid-1")).thenReturn(SessionStatus.ACTIVE);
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
	void sendChecksDestinationExpirySessionRevocationAndAccountStatus() {
		StompUserPrincipal valid = new StompUserPrincipal(1L, "sid-1", Instant.now().plusSeconds(60));
		when(authSessions.checkStatus("sid-1")).thenReturn(SessionStatus.ACTIVE);
		when(authSessions.checkStatus("sid-revoked")).thenReturn(SessionStatus.REVOKED);
		when(authSessions.checkStatus("sid-expired")).thenReturn(SessionStatus.EXPIRED);
		when(authSessions.checkStatus("sid-unknown")).thenReturn(SessionStatus.UNKNOWN);
		when(authSessions.checkStatus("sid-locked")).thenReturn(SessionStatus.ACTIVE);
		when(users.getCurrentUser("1"))
			.thenReturn(new CurrentUserResponse("1", "0000000001", "A", List.of("STUDENT")));

		for (String allowed : List.of("/app/realtime/ping", "/app/realtime/messages", "/app/realtime/receipts")) {
			StompHeaderAccessor ok = StompHeaderAccessor.create(StompCommand.SEND);
			ok.setUser(valid);
			ok.setDestination(allowed);
			interceptor.preSend(MessageBuilder.createMessage(new byte[0], ok.getMessageHeaders()), channel);
		}

		StompHeaderAccessor forbiddenDest = StompHeaderAccessor.create(StompCommand.SEND);
		forbiddenDest.setUser(valid);
		forbiddenDest.setDestination("/app/other");
		assertAuthError(forbiddenDest, "ACCESS_DENIED");

		StompHeaderAccessor expiredToken = StompHeaderAccessor.create(StompCommand.SEND);
		expiredToken.setUser(new StompUserPrincipal(1L, "sid-1", Instant.now().minusSeconds(1)));
		expiredToken.setDestination("/app/realtime/ping");
		assertAuthError(expiredToken, "ACCESS_TOKEN_EXPIRED");

		StompHeaderAccessor revokedSession = StompHeaderAccessor.create(StompCommand.SEND);
		revokedSession.setUser(new StompUserPrincipal(1L, "sid-revoked", Instant.now().plusSeconds(60)));
		revokedSession.setDestination("/app/realtime/messages");
		assertAuthError(revokedSession, "SESSION_REVOKED");

		StompHeaderAccessor expiredSession = StompHeaderAccessor.create(StompCommand.SEND);
		expiredSession.setUser(new StompUserPrincipal(1L, "sid-expired", Instant.now().plusSeconds(60)));
		expiredSession.setDestination("/app/realtime/messages");
		assertAuthError(expiredSession, "ACCESS_TOKEN_EXPIRED");

		StompHeaderAccessor unknownSession = StompHeaderAccessor.create(StompCommand.SEND);
		unknownSession.setUser(new StompUserPrincipal(1L, "sid-unknown", Instant.now().plusSeconds(60)));
		unknownSession.setDestination("/app/realtime/messages");
		assertAuthError(unknownSession, "AUTH_TOKEN_INVALID");

		when(users.getCurrentUser("2"))
			.thenThrow(new ApiException(HttpStatus.FORBIDDEN, ErrorCode.SESSION_UNAVAILABLE, "Locked"));
		StompHeaderAccessor lockedUser = StompHeaderAccessor.create(StompCommand.SEND);
		lockedUser.setUser(new StompUserPrincipal(2L, "sid-locked", Instant.now().plusSeconds(60)));
		lockedUser.setDestination("/app/realtime/messages");
		assertAuthError(lockedUser, "SESSION_UNAVAILABLE");

		when(authSessions.checkStatus("sid-db-err"))
			.thenThrow(new DataAccessResourceFailureException("db down"));
		StompHeaderAccessor dbErrSend = StompHeaderAccessor.create(StompCommand.SEND);
		dbErrSend.setUser(new StompUserPrincipal(1L, "sid-db-err", Instant.now().plusSeconds(60)));
		dbErrSend.setDestination("/app/realtime/messages");
		assertAuthError(dbErrSend, "TEMPORARY_FAILURE");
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
		verify(sessions).sendStompError(isNull(), eq(expectedCode), anyString());
	}
}
