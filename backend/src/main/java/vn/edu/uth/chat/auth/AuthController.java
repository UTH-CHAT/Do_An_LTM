package vn.edu.uth.chat.auth;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.util.StringUtils;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import vn.edu.uth.chat.auth.dto.LoginRequest;
import vn.edu.uth.chat.auth.dto.LoginResponse;

@RestController
@RequestMapping("/api/v1/auth")
public class AuthController {

    private static final String REFRESH_COOKIE_NAME = "__Host-uth_refresh";
    private final AuthService authService;

    public AuthController(AuthService authService) {
        this.authService = authService;
    }

    @PostMapping("/login")
    public ResponseEntity<LoginResponse> login(
            @RequestHeader(value = "X-Auth-Client", required = false) String authClient,
            @RequestHeader(value = "X-Auth-Scope", required = false) String authScope,
            @Valid @RequestBody LoginRequest request,
            HttpServletRequest httpRequest
    ) {
        String normalizedClient = StringUtils.hasText(authClient)
                ? authClient.trim().toLowerCase()
                : "web";

        AuthService.LoginResult result = authService.login(
                normalizedClient,
                authScope,
                request,
                httpRequest.getHeader(HttpHeaders.ORIGIN)
        );

        ResponseEntity.BodyBuilder builder = ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .header("X-Request-Id", resolveRequestId(httpRequest));

        if ("mobile".equals(normalizedClient)) {
            return builder.body(LoginResponse.forMobile(
                    result.accessToken(),
                    result.expiresInSeconds(),
                    result.refreshToken(),
                    result.user(),
                    result.sessionExpiresAt(),
                    result.sessionScope()
            ));
        }

        ResponseCookie cookie = ResponseCookie.from(REFRESH_COOKIE_NAME, result.refreshToken())
                .httpOnly(true)
                .secure(true)
                .sameSite("Lax")
                .path("/")
                .maxAge(result.rememberMe() ? Duration.ofSeconds(result.refreshMaxAgeSeconds()) : Duration.ofSeconds(-1))
                .build();

        return builder
                .header(HttpHeaders.SET_COOKIE, cookie.toString())
                .body(LoginResponse.forWeb(
                        result.accessToken(),
                        result.expiresInSeconds(),
                        result.user(),
                        result.sessionExpiresAt(),
                        result.sessionScope()
                ));
    }

    private String resolveRequestId(HttpServletRequest request) {
        String existing = request.getHeader("X-Request-Id");
        return StringUtils.hasText(existing) ? existing : UUID.randomUUID().toString();
    }

    public interface AuthService {
        LoginResult login(String clientType, String scope, LoginRequest request, String origin);

        record LoginResult(
                String accessToken,
                long expiresInSeconds,
                String refreshToken,
                long refreshMaxAgeSeconds,
                boolean rememberMe,
                LoginResponse.CurrentUserDto user,
                Instant sessionExpiresAt,
                String sessionScope
        ) {}
    }
}
