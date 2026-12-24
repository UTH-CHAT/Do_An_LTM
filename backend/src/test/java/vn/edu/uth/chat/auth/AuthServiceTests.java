package vn.edu.uth.chat.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Optional;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.security.crypto.password.PasswordEncoder;

import vn.edu.uth.chat.common.error.ApiException;
import vn.edu.uth.chat.common.error.ErrorCode;
import vn.edu.uth.chat.user.User;
import vn.edu.uth.chat.user.UserService;

/**
 * Thời gian xử lý tương đương: mọi lần login thất bại phải chạy Argon2 đúng một lần.
 * Đếm số lần gọi thay vì đo mili giây, vì đo thời gian cho kết quả không ổn định.
 */
class AuthServiceTests {

	private final UserService users = mock();

	private final PasswordEncoder encoder = mock();

	private final AccessTokenService accessTokens = mock();

	private final AuthSessionService sessions = mock();

	private AuthService service;

	@BeforeEach
	void setUp() {
		when(encoder.encode(anyString())).thenReturn("hash-gia");
		service = new AuthService(users, encoder, accessTokens, new RefreshTokenGenerator(), sessions);
	}

	@Test
	void unknownAccountIsComparedWithDummyHash() {
		when(users.findByUsername(any())).thenReturn(Optional.empty());
		assertFailsAfterOneCheckAgainst("hash-gia");
	}

	@Test
	void unknownAccountFailsEvenIfDummyHashMatches() {
		when(users.findByUsername(any())).thenReturn(Optional.empty());
		when(encoder.matches(any(), any())).thenReturn(true);
		assertFailsAfterOneCheckAgainst("hash-gia");
	}

	@Test
	void wrongPasswordIsCheckedOnce() {
		when(users.findByUsername(any())).thenReturn(Optional.of(user("ACTIVE")));
		assertFailsAfterOneCheckAgainst("hash-that");
	}

	@Test
	void lockedAccountIsStillChecked() {
		when(users.findByUsername(any())).thenReturn(Optional.of(user("LOCKED")));
		when(encoder.matches(any(), any())).thenReturn(true);
		assertFailsAfterOneCheckAgainst("hash-that");
	}

	@Test
	void noTokenIsIssuedWhenSessionCannotBeSaved() {
		when(users.findByUsername(any())).thenReturn(Optional.of(user("ACTIVE")));
		when(encoder.matches(any(), any())).thenReturn(true);
		when(sessions.create(any(), any(), anyBoolean(), any())).thenThrow(new IllegalStateException("DB lỗi"));

		assertThatThrownBy(() -> service.login(new LoginRequest("001", "mk", false)))
			.isInstanceOf(IllegalStateException.class);
		verifyNoInteractions(accessTokens);
	}

	@Test
	void lockedAccountIsRevokedAndNeverRotated() {
		AuthSession session = new AuthSession("sid-1", 1L, "hash", false, Instant.now().plusSeconds(60));
		when(sessions.findByRefreshToken("cu")).thenReturn(Optional.of(session));
		when(users.isActive(1L)).thenReturn(false);

		assertThatThrownBy(() -> service.refresh("cu")).isInstanceOf(ApiException.class);
		verify(sessions).revokeById("sid-1");
		verify(sessions, never()).rotate(any(), any(), any());
		verifyNoInteractions(accessTokens);
	}

	@Test
	void oldRefreshTokenSurvivesWhenSigningFails() {
		activeSessionExpiringAt(Instant.now().plusSeconds(3600));
		when(accessTokens.issue(any(), any(), any(), any())).thenThrow(new IllegalStateException("Lỗi ký"));

		assertThatThrownBy(() -> service.refresh("cu")).isInstanceOf(IllegalStateException.class);
		verify(sessions, never()).rotate(any(), any(), any());
	}

	/** Thời gian chỉ trôi tới, nên lúc service kiểm thì phiên chắc chắn còn dưới 1 giây. */
	@Test
	void sessionWithLessThanOneSecondLeftIsExpiredAndNotRotated() {
		activeSessionExpiringAt(Instant.now().plusMillis(900));

		assertThatThrownBy(() -> service.refresh("cu")).isInstanceOfSatisfying(ApiException.class,
				ex -> assertThat(ex.getCode()).isEqualTo(ErrorCode.REFRESH_TOKEN_INVALID));
		verify(sessions, never()).rotate(any(), any(), any());
		verifyNoInteractions(accessTokens);
	}

	/** Ký và xoay phải dùng cùng một mốc giờ, và access token không vượt hạn phiên. */
	@Test
	void signingAndRotationShareOneClockReading() {
		Instant sessionExpiresAt = Instant.now().plusSeconds(30).truncatedTo(ChronoUnit.SECONDS);
		activeSessionExpiringAt(sessionExpiresAt);
		when(sessions.rotate(any(), any(), any())).thenReturn(true);

		RefreshResponse response = service.refresh("cu").response();

		ArgumentCaptor<Instant> issuedAt = ArgumentCaptor.captor();
		ArgumentCaptor<Instant> rotatedAt = ArgumentCaptor.captor();
		verify(accessTokens).issue(eq(1L), eq("sid-1"), issuedAt.capture(), eq(sessionExpiresAt));
		verify(sessions).rotate(eq("cu"), eq(response.refreshToken()), rotatedAt.capture());
		assertThat(issuedAt.getValue()).isEqualTo(rotatedAt.getValue().truncatedTo(ChronoUnit.SECONDS));
		assertThat(response.expiresIn())
			.isEqualTo(Duration.between(issuedAt.getValue(), sessionExpiresAt).toSeconds())
			.isBetween(1L, 900L);
	}

	private void activeSessionExpiringAt(Instant expiresAt) {
		AuthSession session = new AuthSession("sid-1", 1L, "hash", false, expiresAt);
		when(sessions.findByRefreshToken("cu")).thenReturn(Optional.of(session));
		when(users.isActive(1L)).thenReturn(true);
	}

	private void assertFailsAfterOneCheckAgainst(String hash) {
		assertThatThrownBy(() -> service.login(new LoginRequest("001", "mk", false))).isInstanceOf(ApiException.class);
		verify(encoder, times(1)).matches(any(), any());
		verify(encoder).matches(any(), eq(hash));
		verifyNoInteractions(accessTokens, sessions);
	}

	private static User user(String status) {
		return new User("001", "hash-that", "Thử", "STUDENT", status);
	}
}
