package vn.edu.uth.chat.auth;

import java.time.Duration;

import jakarta.servlet.http.Cookie;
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

import vn.edu.uth.chat.common.config.AppSecurityProperties;
import vn.edu.uth.chat.common.error.ApiErrors;
import vn.edu.uth.chat.common.error.ApiException;
import vn.edu.uth.chat.common.error.ErrorCode;

/** API đăng nhập, làm mới phiên và đăng xuất. Lớp này chỉ lo phần HTTP: header, cookie, hình dạng phản hồi theo từng kênh. */
@RestController
class AuthController {

	static final String LOGIN_PATH = "/api/v1/auth/login";

	static final String REFRESH_PATH = "/api/v1/auth/refresh";

	static final String LOGOUT_PATH = "/api/v1/auth/logout";

	static final String REFRESH_COOKIE = "__Host-uth_refresh";

	private final AuthService authService;

	private final AuthSessionService sessions;

	private final AppSecurityProperties securityProperties;

	AuthController(AuthService authService, AuthSessionService sessions, AppSecurityProperties securityProperties) {
		this.authService = authService;
		this.sessions = sessions;
		this.securityProperties = securityProperties;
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
		return response.header(HttpHeaders.SET_COOKIE, refreshCookie(result.refreshToken(), body.rememberMe(), AuthService.SESSION_LIFETIME))
			.body(result.withoutRefreshToken());
	}

	/** Đổi refresh token cũ lấy cặp token mới. Khi lỗi 401 không xóa cookie: tab khác có thể vừa nhận cookie mới. */
	@SecurityRequirements // Swagger: API này không nhận access token.
	@PostMapping(REFRESH_PATH)
	ResponseEntity<RefreshResponse> refresh(@RequestHeader("X-Auth-Client") String client,
			@RequestHeader(name = "X-Auth-Scope", defaultValue = "standard") String scope,
			HttpServletRequest request) {
		boolean web = client.equals("web");
		String token = readRefreshToken(client, scope, request);
		if (scope.equals("maintenance")) {
			// Chưa có phiên bảo trì nào, nên không refresh token nào hợp lệ với scope này. Phiên thường giữ nguyên.
			throw AuthService.invalidRefreshToken();
		}

		AuthService.RefreshResult result = authService.refresh(token);

		RefreshResponse body = result.response();
		ResponseEntity.BodyBuilder response = ResponseEntity.ok().cacheControl(CacheControl.noStore());
		if (!web) {
			return response.body(body);
		}
		return response
			.header(HttpHeaders.SET_COOKIE,
					refreshCookie(body.refreshToken(), result.rememberMe(), result.sessionRemaining()))
			.body(body.withoutRefreshToken());
	}

	/**
	 * Thu hồi phiên của refresh token gửi kèm. Token thiếu, lạ hoặc đã đăng xuất vẫn trả 204 như bình thường,
	 * để không lộ phiên nào có tồn tại. Mọi bước kiểm phải xong trước khi đụng tới phiên.
	 */
	@SecurityRequirements // Swagger: API này không nhận access token.
	@PostMapping(LOGOUT_PATH)
	ResponseEntity<Void> logout(@RequestHeader("X-Auth-Client") String client,
			@RequestHeader(name = "X-Auth-Scope", defaultValue = "standard") String scope,
			HttpServletRequest request) {
		boolean web = client.equals("web");
		// Header scope không cấp quyền, nên logout xử lý "standard" và "maintenance" như nhau.
		String token = readRefreshToken(client, scope, request);
		if (!token.isEmpty()) {
			sessions.revoke(token);
		}

		ResponseEntity.HeadersBuilder<?> response = ResponseEntity.noContent().cacheControl(CacheControl.noStore());
		if (web) {
			response.header(HttpHeaders.SET_COOKIE, baseCookie("").maxAge(0).build().toString());
		}
		return response.build();
	}

	/**
	 * Dùng chung cho refresh và logout: kiểm kênh, Origin, trộn kênh, scope rồi mới đọc refresh token.
	 * @return refresh token, rỗng nếu client không gửi
	 */
	private String readRefreshToken(String client, String scope, HttpServletRequest request) {
		boolean web = client.equals("web");
		if (!web && !client.equals("mobile")) {
			throw invalidRequest();
		}
		checkOrigin(request, web);
		Cookie cookie = WebUtils.getCookie(request, REFRESH_COOKIE);
		if (web ? hasBearer(request) : cookie != null) {
			throw invalidRequest();
		}
		if (!scope.equals("standard") && !scope.equals("maintenance")) {
			throw invalidRequest();
		}
		if (web) {
			return cookie == null ? "" : cookie.getValue();
		}
		return bearerToken(request);
	}

	/** Contract: Web phải có Origin trong danh sách cho phép, mobile không được gửi Origin. */
	private void checkOrigin(HttpServletRequest request, boolean web) {
		String origin = request.getHeader(HttpHeaders.ORIGIN);
		boolean allowed = web ? origin != null && securityProperties.corsAllowedOrigins().contains(origin)
				: origin == null;
		if (!allowed) {
			throw new ApiException(HttpStatus.FORBIDDEN, ErrorCode.ORIGIN_NOT_ALLOWED,
					"Nguồn gọi (Origin) không được phép.");
		}
	}

	private static boolean hasBearer(HttpServletRequest request) {
		String authorization = request.getHeader(HttpHeaders.AUTHORIZATION);
		return authorization != null && authorization.regionMatches(true, 0, "Bearer", 0, 6);
	}

	/** Chuỗi sau "Bearer ". Thiếu header hoặc thiếu dấu cách (như "Bearerabc") thì coi như không gửi token. */
	private static String bearerToken(HttpServletRequest request) {
		String authorization = request.getHeader(HttpHeaders.AUTHORIZATION);
		boolean valid = authorization != null && authorization.regionMatches(true, 0, "Bearer ", 0, 7);
		return valid ? authorization.substring(7).strip() : "";
	}

	/** Contract: login không nhận Bearer token, và mobile không được mang cookie phiên của Web. */
	private static void rejectForeignCredentials(HttpServletRequest request, boolean web) {
		if (hasBearer(request) || (!web && WebUtils.getCookie(request, REFRESH_COOKIE) != null)) {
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

	private static String refreshCookie(String token, boolean rememberMe, Duration sessionRemaining) {
		ResponseCookie.ResponseCookieBuilder cookie = baseCookie(token);
		if (rememberMe) {
			cookie.maxAge(sessionRemaining);
		}
		// Không có Max-Age: trình duyệt xóa cookie khi đóng.
		return cookie.build().toString();
	}

	/** Lúc tạo và lúc xóa phải dùng cùng thuộc tính, nếu không trình duyệt sẽ không xóa cookie. */
	private static ResponseCookie.ResponseCookieBuilder baseCookie(String value) {
		return ResponseCookie.from(REFRESH_COOKIE, value).httpOnly(true).secure(true).sameSite("Lax").path("/");
	}

	private static ApiException invalidRequest() {
		return new ApiException(HttpStatus.BAD_REQUEST, ErrorCode.INVALID_REQUEST, ApiErrors.messageFor(400));
	}
}
