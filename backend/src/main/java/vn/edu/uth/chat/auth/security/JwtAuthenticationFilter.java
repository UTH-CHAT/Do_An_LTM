package vn.edu.uth.chat.auth.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.List;
import java.util.Optional;
import org.springframework.http.HttpHeaders;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.authentication.WebAuthenticationDetailsSource;
import org.springframework.util.StringUtils;
import org.springframework.web.filter.OncePerRequestFilter;
import vn.edu.uth.chat.common.error.ApiErrorWriter;
import vn.edu.uth.chat.common.error.ErrorCode;

public class JwtAuthenticationFilter extends OncePerRequestFilter {

    private final JwtTokenValidator tokenValidator;
    private final ApiErrorWriter errorWriter;

    public JwtAuthenticationFilter(JwtTokenValidator tokenValidator, ApiErrorWriter errorWriter) {
        this.tokenValidator = tokenValidator;
        this.errorWriter = errorWriter;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        String path = request.getRequestURI();
        return path.equals("/api/v1/auth/login")
                || path.equals("/api/v1/auth/refresh")
                || path.equals("/api/v1/auth/forgot-password")
                || path.equals("/api/v1/auth/verify-otp")
                || path.equals("/api/v1/auth/reset-password")
                || path.equals("/actuator/health")
                || path.startsWith("/actuator/health/");
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain
    ) throws ServletException, IOException {
        String header = request.getHeader(HttpHeaders.AUTHORIZATION);
        if (!StringUtils.hasText(header) || !header.startsWith("Bearer ")) {
            filterChain.doFilter(request, response);
            return;
        }

        String token = header.substring(7).trim();
        JwtClaims claims = tokenValidator.parseAndValidate(token).orElse(null);
        if (claims == null || !"access".equals(claims.tokenType())) {
            SecurityContextHolder.clearContext();
            errorWriter.write(request, response, 401, ErrorCode.AUTH_TOKEN_INVALID,
                    "Phiên truy cập không hợp lệ hoặc đã hết hạn.");
            return;
        }

        List<SimpleGrantedAuthority> authorities = claims.roles().stream()
                .map(r -> r.startsWith("ROLE_") ? r : "ROLE_" + r)
                .map(SimpleGrantedAuthority::new)
                .toList();

        var authentication = new UsernamePasswordAuthenticationToken(claims, null, authorities);
        authentication.setDetails(new WebAuthenticationDetailsSource().buildDetails(request));
        SecurityContextHolder.getContext().setAuthentication(authentication);

        filterChain.doFilter(request, response);
    }

    public record JwtClaims(
            String subjectUserId,
            String username,
            String sessionId,
            String tokenType,
            String scope,
            List<String> roles
    ) {}

    public interface JwtTokenValidator {
        Optional<JwtClaims> parseAndValidate(String token);
    }
}
