package vn.edu.uth.chat.auth;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.util.Optional;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.password.PasswordEncoder;

import vn.edu.uth.chat.common.error.ApiException;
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
