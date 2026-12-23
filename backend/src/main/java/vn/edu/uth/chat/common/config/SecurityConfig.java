package vn.edu.uth.chat.common.config;

import java.util.List;

import jakarta.servlet.DispatcherType;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.argon2.Argon2PasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import vn.edu.uth.chat.auth.security.JwtAuthenticationFilter;
import vn.edu.uth.chat.common.error.ApiErrorWriter;
import vn.edu.uth.chat.common.error.ErrorCode;

@Configuration
public class SecurityConfig {

        private static final String[] API_DOCS_PATHS = {
                "/swagger-ui.html", "/swagger-ui/**", "/v3/api-docs", "/v3/api-docs/**"
        };

        private static final String[] PUBLIC_AUTH_PATHS = {
                "/api/v1/auth/login",
                "/api/v1/auth/refresh",
                "/api/v1/auth/forgot-password",
                "/api/v1/auth/verify-otp",
                "/api/v1/auth/reset-password"
        };

        @Bean
        JwtAuthenticationFilter jwtAuthenticationFilter(
                JwtAuthenticationFilter.JwtTokenValidator tokenValidator,
                ApiErrorWriter errorWriter
        ) {
                return new JwtAuthenticationFilter(tokenValidator, errorWriter);
        }

        @Bean
        SecurityFilterChain securityFilterChain(
                HttpSecurity http,
                AppSecurityProperties props,
                ApiErrorWriter errorWriter,
                JwtAuthenticationFilter jwtAuthenticationFilter
        ) throws Exception {
                http
                        .csrf(AbstractHttpConfigurer::disable)
                        .cors(cors -> cors.configurationSource(corsConfigurationSource(props)))
                        .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                        .formLogin(AbstractHttpConfigurer::disable)
                        .httpBasic(AbstractHttpConfigurer::disable)
                        .logout(AbstractHttpConfigurer::disable)
                        .requestCache(AbstractHttpConfigurer::disable)
                        .authorizeHttpRequests(auth -> {
                                auth.dispatcherTypeMatchers(DispatcherType.ERROR).permitAll();
                                auth.requestMatchers(HttpMethod.OPTIONS, "/**").permitAll();
                                auth.requestMatchers("/actuator/health", "/actuator/health/**").permitAll();
                                auth.requestMatchers(PUBLIC_AUTH_PATHS).permitAll();
                                if (props.publicApiDocs()) {
                                        auth.requestMatchers(API_DOCS_PATHS).permitAll();
                                }
                                auth.anyRequest().authenticated();
                        })
                        .exceptionHandling(ex -> ex
                                .authenticationEntryPoint((request, response, e) -> errorWriter.write(
                                        request, response, 401, ErrorCode.AUTH_TOKEN_INVALID,
                                        "Phiên truy cập không hợp lệ hoặc đã hết hạn."))
                                .accessDeniedHandler((request, response, e) -> errorWriter.write(
                                        request, response, 403, ErrorCode.ACCESS_DENIED,
                                        "Bạn không có quyền thực hiện yêu cầu này.")))
                        .addFilterBefore(jwtAuthenticationFilter, UsernamePasswordAuthenticationFilter.class);
                return http.build();
        }

        @Bean
        PasswordEncoder passwordEncoder() {
                return new Argon2PasswordEncoder(16, 32, 1, 19 * 1024, 2);
        }

        private CorsConfigurationSource corsConfigurationSource(AppSecurityProperties props) {
                UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
                if (props.corsAllowedOrigins().isEmpty()) {
                        return source;
                }
                CorsConfiguration config = new CorsConfiguration();
                config.setAllowedOrigins(props.corsAllowedOrigins());
                config.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
                config.setAllowedHeaders(List.of(
                        "Authorization", "Content-Type", "X-Auth-Client", "X-Auth-Scope", "X-Request-Id"
                ));
                config.setExposedHeaders(List.of("X-Request-Id", "Retry-After", "WWW-Authenticate"));
                config.setAllowCredentials(true);
                config.setMaxAge(3600L);
                source.registerCorsConfiguration("/**", config);
                return source;
        }
}
