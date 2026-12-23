package vn.edu.uth.chat.auth.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.time.Instant;
import java.util.List;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record LoginResponse(
        String accessToken,
        String tokenType,
        long expiresIn,
        String refreshToken,
        CurrentUserDto user,
        Instant sessionExpiresAt,
        String sessionScope
) {
    public static LoginResponse forWeb(
            String accessToken,
            long expiresIn,
            CurrentUserDto user,
            Instant sessionExpiresAt,
            String sessionScope
    ) {
        return new LoginResponse(accessToken, "Bearer", expiresIn, null, user, sessionExpiresAt, sessionScope);
    }

    public static LoginResponse forMobile(
            String accessToken,
            long expiresIn,
            String refreshToken,
            CurrentUserDto user,
            Instant sessionExpiresAt,
            String sessionScope
    ) {
        return new LoginResponse(accessToken, "Bearer", expiresIn, refreshToken, user, sessionExpiresAt, sessionScope);
    }

    public record CurrentUserDto(
            String id,
            String identifier,
            String displayName,
            List<String> roles
    ) {}
}
