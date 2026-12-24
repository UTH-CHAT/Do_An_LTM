package vn.edu.uth.chat.auth;

import java.time.Instant;

import com.fasterxml.jackson.annotation.JsonInclude;

/**
 * Kết quả làm mới phiên. Mobile nhận đủ các trường ({@code MobileRefreshResponse}); Web nhận bản không có
 * {@code refreshToken} ({@code WebRefreshResponse}) vì token đó đi bằng cookie.
 */
public record RefreshResponse(String accessToken, String tokenType, long expiresIn,
		@JsonInclude(JsonInclude.Include.NON_NULL) String refreshToken, Instant sessionExpiresAt,
		String sessionScope) {

	RefreshResponse withoutRefreshToken() {
		return new RefreshResponse(accessToken, tokenType, expiresIn, null, sessionExpiresAt, sessionScope);
	}

	@Override
	public String toString() {
		// Spring có thể ghi object này ra log ở mức DEBUG: không in token.
		return "RefreshResponse[accessToken=***, refreshToken=***]";
	}
}
