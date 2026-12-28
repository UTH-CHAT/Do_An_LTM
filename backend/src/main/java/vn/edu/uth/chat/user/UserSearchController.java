package vn.edu.uth.chat.user;

import java.util.List;
import java.util.Map;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/v1/users")
public class UserSearchController {

	private final JdbcTemplate jdbcTemplate;

	public UserSearchController(JdbcTemplate jdbcTemplate) {
		this.jdbcTemplate = jdbcTemplate;
	}

	private long parseUserId(String rawId) {
		try {
			return Long.parseLong(rawId.trim());
		} catch (Exception ex) {
			throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid user id in token");
		}
	}

	private long resolveCurrentUserId(Authentication authentication) {
		if (authentication == null || !authentication.isAuthenticated()) {
			throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Unauthorized");
		}

		Object principal = authentication.getPrincipal();
		if (principal instanceof Long id) {
			return id;
		}
		if (principal instanceof Jwt jwt) {
			return extractIdFromJwt(jwt);
		}
		if (authentication instanceof JwtAuthenticationToken jwtAuth) {
			return extractIdFromJwt(jwtAuth.getToken());
		}

		String name = authentication.getName();
		if (name == null || name.isBlank() || "anonymousUser".equalsIgnoreCase(name)) {
			throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Unauthorized");
		}
		return parseUserId(name);
	}

	private long extractIdFromJwt(Jwt jwt) {
		Map<String, Object> claims = jwt.getClaims();
		for (String key : List.of("uid", "userId", "user_id", "id")) {
			Object value = claims.get(key);
			if (value != null) {
				return parseUserId(String.valueOf(value));
			}
		}
		if (jwt.getSubject() != null && !jwt.getSubject().isBlank()) {
			return parseUserId(jwt.getSubject());
		}
		throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Missing user id claim");
	}

	@GetMapping("/search")
	public List<UserSearchResponse> searchUsers(
		@RequestParam String q,
		@RequestParam(defaultValue = "20") int limit,
		Authentication authentication
	) {
		long currentUserId = resolveCurrentUserId(authentication);

		String keyword = q == null ? "" : q.trim();
		if (keyword.length() < 2) {
			throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Query must be at least 2 characters");
		}

		int safeLimit = Math.max(1, Math.min(limit, 50));
		String pattern = "%" + keyword.toLowerCase() + "%";

		String sql = """
			SELECT id, username, display_name
			FROM users
			WHERE status = 'ACTIVE'
			  AND id <> ?
			  AND (LOWER(username) LIKE ? OR LOWER(display_name) LIKE ?)
			ORDER BY display_name ASC
			LIMIT ?
			""";

		return jdbcTemplate.query(
			sql,
			(rs, rowNum) -> new UserSearchResponse(
				String.valueOf(rs.getLong("id")),
				rs.getString("username"),
				rs.getString("display_name")
			),
			currentUserId,
			pattern,
			pattern,
			safeLimit
		);
	}
}