package vn.edu.uth.chat.auth;

import jakarta.servlet.http.HttpServletRequest;

import io.swagger.v3.oas.annotations.security.SecurityRequirements;

import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.util.WebUtils;

import vn.edu.uth.chat.common.error.ApiErrors;
import vn.edu.uth.chat.common.error.ApiException;
import vn.edu.uth.chat.common.error.ErrorCode;

/** API đăng nhập. Lớp này chỉ lo phần HTTP: header, cookie, hình dạng phản hồi theo từng kênh. */
@RestController
class AuthController {

	static final String LOGIN_PATH = "/api/v1/auth/login";

	static final String REFRESH_COOKIE = "__Host-uth_refresh";

	private final AuthService authService;

	AuthController(AuthService authService) {
		this.authService = authService;
	}

	@SecurityRequirements // Swagger: API này không gửi Bearer token.
	@PostMapping(path = LOGIN_PATH, consumes = MediaType.APPLICATION_JSON_VALUE)
	ResponseEntity<LoginResponse> login(@RequestHeader("X-Auth-Client") String client,
			@RequestHeader(name = "X-Auth-Scope", defaultValue = "standard") String scope,
			@RequestBody LoginRequest body, HttpServletRequest request) {
		boolean web = client.equals("web");
		if (!web && !client.equals("mobile")) {
			throw invalidRequest();
		}
		rejectForeignCredentials(request, web);
		checkScope(scope);

		LoginResponse result = authService.login(body);

		ResponseEntity.BodyBuilder response = ResponseEntity.ok().cacheControl(CacheControl.noStore());
		if (!web) {
			return response.body(result);
		}
		return response.header(HttpHeaders.SET_COOKIE, refreshCookie(result.refreshToken(), body.rememberMe()))
			.body(result.withoutRefreshToken());
	}

	/** Contract: login không nhận Bearer token, và mobile không được mang cookie phiên của Web. */
	private static void rejectForeignCredentials(HttpServletRequest request, boolean web) {
		String authorization = request.getHeader(HttpHeaders.AUTHORIZATION);
		boolean hasBearer = authorization != null && authorization.regionMatches(true, 0, "Bearer", 0, 6);
		if (hasBearer || (!web && WebUtils.getCookie(request, REFRESH_COOKIE) != null)) {
			throw invalidRequest();
		}
	}

	/** Phiên bảo trì chưa làm trong tuần 2: từ chối rõ ràng, không âm thầm cấp phiên thường. */
	private static void checkScope(String scope) {
		if (scope.equals("maintenance")) {
			throw new ApiException(HttpStatus.FORBIDDEN, ErrorCode.ACCESS_DENIED, ApiErrors.messageFor(403));
		}
		if (!scope.equals("standard")) {
			throw invalidRequest();
		}
	}

	private static String refreshCookie(String token, boolean rememberMe) {
		ResponseCookie.ResponseCookieBuilder cookie = ResponseCookie.from(REFRESH_COOKIE, token)
			.httpOnly(true)
			.secure(true)
			.sameSite("Lax")
			.path("/");
		if (rememberMe) {
			cookie.maxAge(AuthService.SESSION_LIFETIME);
		}
		// Không có Max-Age: trình duyệt xóa cookie khi đóng.
		return cookie.build().toString();
	}

	private static ApiException invalidRequest() {
		return new ApiException(HttpStatus.BAD_REQUEST, ErrorCode.INVALID_REQUEST, ApiErrors.messageFor(400));
	}
}
