package vn.edu.uth.chat.auth;

import java.io.IOException;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import org.springframework.security.core.AuthenticationException;
import org.springframework.security.oauth2.jwt.JwtValidationException;
import org.springframework.security.web.AuthenticationEntryPoint;
import org.springframework.stereotype.Component;

import vn.edu.uth.chat.common.error.ApiErrorWriter;
import vn.edu.uth.chat.common.error.ApiErrors;
import vn.edu.uth.chat.common.error.ErrorCode;

/**
 * Trả 401 khi request chưa xác thực được: {@code ACCESS_TOKEN_EXPIRED} nếu token đúng chữ ký nhưng hết hạn,
 * còn lại (thiếu, sai) là {@code AUTH_TOKEN_INVALID}.
 */
@Component
class JwtAuthenticationEntryPoint implements AuthenticationEntryPoint {

	private final ApiErrorWriter errorWriter;

	JwtAuthenticationEntryPoint(ApiErrorWriter errorWriter) {
		this.errorWriter = errorWriter;
	}

	@Override
	public void commence(HttpServletRequest request, HttpServletResponse response, AuthenticationException ex)
			throws IOException {
		ErrorCode code = isExpired(ex) ? ErrorCode.ACCESS_TOKEN_EXPIRED : ErrorCode.AUTH_TOKEN_INVALID;
		errorWriter.write(request, response, 401, code, ApiErrors.messageFor(401));
	}

	private static boolean isExpired(AuthenticationException ex) {
		return ex.getCause() instanceof JwtValidationException invalid
				&& invalid.getErrors().stream().allMatch(error -> JwtConfig.EXPIRED.equals(error.getErrorCode()));
	}
}
