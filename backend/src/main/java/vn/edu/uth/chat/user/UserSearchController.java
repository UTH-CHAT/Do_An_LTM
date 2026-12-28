package vn.edu.uth.chat.user;

import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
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

    private long parseId(String rawId) {
        try {
            return Long.parseLong(rawId);
        } catch (NumberFormatException ex) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid user id: " + rawId);
        }
    }

    @GetMapping("/search")
    public List<UserSearchResponse> searchUsers(
            @RequestParam String q,
            @RequestParam(defaultValue = "20") int limit,
            Authentication authentication
    ) {
        String keyword = q == null ? "" : q.trim();
        if (keyword.length() < 2) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Query must be at least 2 characters");
        }

        long currentUserId = parseId(authentication.getName());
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
            currentUserId, pattern, pattern, safeLimit
        );
    }
}
