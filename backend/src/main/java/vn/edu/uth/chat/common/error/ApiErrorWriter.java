package vn.edu.uth.chat.common.error;

import java.io.IOException;
import java.util.Set;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;

import tools.jackson.databind.json.JsonMapper;
import vn.edu.uth.chat.common.web.RequestIdFilter;

/**
 * Ghi {@link ApiError} thẳng ra servlet response. Dùng ở những chỗ nằm ngoài Spring MVC
 * (Spring Security filter, error dispatch), nơi {@code @RestControllerAdvice} không chạy tới.
 */
@Component
public class ApiErrorWriter {

	/** Các mã lỗi 401 cần header {@code WWW-Authenticate: Bearer} theo contract. */
	private static final Set<ErrorCode> BEARER_CHALLENGE_CODES = Set.of(ErrorCode.AUTH_TOKEN_INVALID,
			ErrorCode.ACCESS_TOKEN_EXPIRED, ErrorCode.SESSION_REVOKED, ErrorCode.REFRESH_TOKEN_INVALID);

	private final JsonMapper jsonMapper;

	public ApiErrorWriter(JsonMapper jsonMapper) {
		this.jsonMapper = jsonMapper;
	}

	public void write(HttpServletRequest request, HttpServletResponse response, int status, ErrorCode code,
			String message) throws IOException {
		if (response.isCommitted()) {
			return;
		}
		String requestId = RequestIdFilter.currentRequestId(request);
		response.resetBuffer();
		response.setStatus(status);
		response.setHeader(RequestIdFilter.HEADER, requestId);
		response.setHeader(HttpHeaders.CACHE_CONTROL, "no-store");
		if (needsBearerChallenge(code)) {
			response.setHeader(HttpHeaders.WWW_AUTHENTICATE, "Bearer");
		}
		response.setContentType(MediaType.APPLICATION_JSON_VALUE);
		response.setCharacterEncoding("UTF-8");
		jsonMapper.writeValue(response.getOutputStream(), new ApiError(code, message, requestId));
	}

	public void write(HttpServletRequest request, HttpServletResponse response, int status) throws IOException {
		write(request, response, status, ApiErrors.codeFor(status), ApiErrors.messageFor(status));
	}

	public static boolean needsBearerChallenge(ErrorCode code) {
		return BEARER_CHALLENGE_CODES.contains(code);
	}
}
