package vn.edu.uth.chat.auth.security;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Date;
import java.util.List;
import java.util.Optional;
import javax.crypto.SecretKey;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;

@Service
public class JwtTokenService implements JwtAuthenticationFilter.JwtTokenValidator {

    private final SecretKey signingKey;
    private final long accessTtlSeconds;

    public JwtTokenService(
            @Value("${app.security.jwt-secret:}") String jwtSecret,
            @Value("${app.security.jwt-access-ttl-seconds:900}") long accessTtlSeconds
    ) {
        if (!StringUtils.hasText(jwtSecret) || jwtSecret.getBytes(StandardCharsets.UTF_8).length < 32) {
            throw new IllegalStateException("JWT_SECRET phải có tối thiểu 32 bytes.");
        }
        this.signingKey = Keys.hmacShaKeyFor(jwtSecret.getBytes(StandardCharsets.UTF_8));
        this.accessTtlSeconds = accessTtlSeconds;
    }

    public String issueAccessToken(
            String userId,
            String username,
            String sessionId,
            String scope,
            List<String> roles,
            Instant now
    ) {
        Instant exp = now.plusSeconds(accessTtlSeconds);
        return Jwts.builder()
                .subject(userId)
                .issuedAt(Date.from(now))
                .expiration(Date.from(exp))
                .claim("username", username)
                .claim("sid", sessionId)
                .claim("typ", "access")
                .claim("scope", scope)
                .claim("roles", roles)
                .signWith(signingKey)
                .compact();
    }

    public long getAccessTtlSeconds() {
        return accessTtlSeconds;
    }

    @Override
    public Optional<JwtAuthenticationFilter.JwtClaims> parseAndValidate(String token) {
        try {
            Claims claims = Jwts.parser()
                    .verifyWith(signingKey)
                    .build()
                    .parseSignedClaims(token)
                    .getPayload();

            String typ = claims.get("typ", String.class);
            String sid = claims.get("sid", String.class);
            String username = claims.get("username", String.class);
            String scope = claims.get("scope", String.class);
            @SuppressWarnings("unchecked")
            List<String> roles = claims.get("roles", List.class);

            return Optional.of(new JwtAuthenticationFilter.JwtClaims(
                    claims.getSubject(),
                    username,
                    sid,
                    typ,
                    scope,
                    roles == null ? List.of() : roles
            ));
        } catch (JwtException | IllegalArgumentException ex) {
            return Optional.empty();
        }
    }
}
