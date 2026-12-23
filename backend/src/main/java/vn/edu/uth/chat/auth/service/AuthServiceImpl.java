package vn.edu.uth.chat.auth.service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;
import vn.edu.uth.chat.auth.AuthController;
import vn.edu.uth.chat.auth.dto.LoginRequest;
import vn.edu.uth.chat.auth.dto.LoginResponse;
import vn.edu.uth.chat.auth.entity.AuthSessionEntity;
import vn.edu.uth.chat.auth.repository.AuthSessionRepository;
import vn.edu.uth.chat.auth.security.JwtTokenService;
import vn.edu.uth.chat.common.config.AppSecurityProperties;
import vn.edu.uth.chat.common.error.ApiException;
import vn.edu.uth.chat.common.error.ErrorCode;
import vn.edu.uth.chat.user.entity.UserEntity;
import vn.edu.uth.chat.user.repository.UserRepository;

@Service
public class AuthServiceImpl implements AuthController.AuthService {

    private static final SecureRandom SECURE_RANDOM = new SecureRandom();

    private final UserRepository userRepository;
    private final AuthSessionRepository authSessionRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtTokenService jwtTokenService;
    private final AppSecurityProperties securityProperties;
    private final long refreshTtlSeconds;
    private final long rememberMeRefreshTtlSeconds;
    private final long absoluteMaxAgeSeconds;

    public AuthServiceImpl(
            UserRepository userRepository,
            AuthSessionRepository authSessionRepository,
            PasswordEncoder passwordEncoder,
            JwtTokenService jwtTokenService,
            AppSecurityProperties securityProperties,
            @Value("${app.security.refresh-ttl-seconds:604800}") long refreshTtlSeconds,
            @Value("${app.security.refresh-remember-ttl-seconds:2592000}") long rememberMeRefreshTtlSeconds,
            @Value("${app.security.session-absolute-ttl-seconds:7776000}") long absoluteMaxAgeSeconds
    ) {
        this.userRepository = userRepository;
        this.authSessionRepository = authSessionRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtTokenService = jwtTokenService;
        this.securityProperties = securityProperties;
        this.refreshTtlSeconds = refreshTtlSeconds;
        this.rememberMeRefreshTtlSeconds = rememberMeRefreshTtlSeconds;
        this.absoluteMaxAgeSeconds = absoluteMaxAgeSeconds;
    }

    @Override
    @Transactional
    public LoginResult login(String clientType, String scope, LoginRequest request, String origin) {
        String normalizedClient = normalizeClientType(clientType);
        if ("web".equals(normalizedClient) && StringUtils.hasText(origin)) {
            List<String> allowed = securityProperties.corsAllowedOrigins();
            if (allowed == null || !allowed.contains(origin.trim())) {
                throw new ApiException(HttpStatus.UNAUTHORIZED, ErrorCode.ORIGIN_NOT_ALLOWED,
                        "Origin không được phép.");
            }
        }

        String identifier = request.identifier() == null ? "" : request.identifier().trim();
        UserEntity user = userRepository.findByUsername(identifier)
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, ErrorCode.AUTH_TOKEN_INVALID,
                        "Thông tin đăng nhập không chính xác."));

        if (!"ACTIVE".equalsIgnoreCase(user.getStatus())) {
            throw new ApiException(HttpStatus.FORBIDDEN, ErrorCode.ACCESS_DENIED,
                    "Tài khoản đang bị khóa hoặc chưa kích hoạt.");
        }

        if (!passwordEncoder.matches(request.password(), user.getPasswordHash())) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, ErrorCode.AUTH_TOKEN_INVALID,
                    "Thông tin đăng nhập không chính xác.");
        }

        Instant now = Instant.now();
        boolean rememberMe = Boolean.TRUE.equals(request.rememberMe());
        long refreshMaxAge = rememberMe ? rememberMeRefreshTtlSeconds : refreshTtlSeconds;
        Instant expiresAt = now.plusSeconds(refreshMaxAge);
        Instant absoluteExpiresAt = now.plusSeconds(absoluteMaxAgeSeconds);

        String sessionId = UUID.randomUUID().toString().replace("-", "");
        String rawRefreshToken = generateOpaqueToken();
        String refreshTokenHash = sha256Hex(rawRefreshToken);
        String resolvedScope = StringUtils.hasText(scope) ? scope.trim() : "chat.full";

        AuthSessionEntity session = new AuthSessionEntity();
        session.setSessionId(sessionId);
        session.setUserId(user.getId());
        session.setClientType(normalizedClient);
        session.setScope(resolvedScope);
        session.setRememberMe(rememberMe);
        session.setRefreshTokenHash(refreshTokenHash);
        session.setExpiresAt(expiresAt);
        session.setAbsoluteExpiresAt(absoluteExpiresAt);
        session.setCreatedAt(now);
        session.setLastUsedAt(now);
        authSessionRepository.save(session);

        List<String> roles = List.of("ROLE_USER");
        String accessToken = jwtTokenService.issueAccessToken(
                String.valueOf(user.getId()),
                user.getUsername(),
                sessionId,
                resolvedScope,
                roles,
                now
        );

        String displayName = StringUtils.hasText(user.getDisplayName())
                ? user.getDisplayName()
                : user.getUsername();

        LoginResponse.CurrentUserDto userDto = new LoginResponse.CurrentUserDto(
                String.valueOf(user.getId()),
                user.getUsername(),
                displayName,
                roles
        );

        return new LoginResult(
                accessToken,
                jwtTokenService.getAccessTtlSeconds(),
                rawRefreshToken,
                refreshMaxAge,
                rememberMe,
                userDto,
                expiresAt,
                resolvedScope
        );
    }

    private String normalizeClientType(String clientType) {
        if (!StringUtils.hasText(clientType)) {
            return "web";
        }
        String lower = clientType.trim().toLowerCase(Locale.ROOT);
        return "mobile".equals(lower) ? "mobile" : "web";
    }

    private String generateOpaqueToken() {
        byte[] bytes = new byte[32];
        SECURE_RANDOM.nextBytes(bytes);
        return HexFormat.of().formatHex(bytes);
    }

    private String sha256Hex(String value) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] digest = md.digest(value.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 không khả dụng", ex);
        }
    }
}
