package vn.edu.uth.chat.auth;

import java.time.Instant;

import com.fasterxml.jackson.annotation.JsonInclude;

import vn.edu.uth.chat.user.CurrentUserResponse;

/**
 * Kết quả đăng nhập. Mobile nhận đủ các trường ({@code MobileLoginResponse}); Web nhận bản không có
 * {@code refreshToken} ({@code WebLoginResponse}) vì token đó đi bằng cookie.
 */
public record LoginResponse(String accessToken, String tokenType, long expiresIn,
		@JsonInclude(JsonInclude.Include.NON_NULL) String refreshToken, CurrentUserResponse user,
		Instant sessionExpiresAt, String sessionScope) {

	LoginResponse withoutRefreshToken() {
		return new LoginResponse(accessToken, tokenType, expiresIn, null, user, sessionExpiresAt, sessionScope);
	}

	@Override
	public String toString() {
		// Spring có thể ghi object này ra log ở mức DEBUG: không in token.
		return "LoginResponse[accessToken=***, refreshToken=***]";
	}
}
