package vn.edu.uth.chat.user;

import java.security.Principal;
import java.util.List;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/users")
public class UserSearchController {

    private final JdbcTemplate jdbcTemplate;

    public UserSearchController(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    @GetMapping("/search")
    public List<UserSearchResponse> searchUsers(
            @RequestParam(defaultValue = "") String q,
            @RequestParam(defaultValue = "20") int limit,
            Principal principal
    ) {
        String keyword = q.trim();
        int safeLimit = Math.max(1, Math.min(limit, 50));
        String pattern = "%" + keyword.toLowerCase() + "%";
        String currentUsername = principal != null ? principal.getName() : "";

        String sql = """
            SELECT id, username, display_name, role, status
            FROM users
            WHERE status = 'ACTIVE'
              AND username <> ?
              AND (LOWER(username) LIKE ? OR LOWER(display_name) LIKE ?)
            ORDER BY display_name ASC
            LIMIT ?
            """;

        return jdbcTemplate.query(
            sql,
            (rs, rowNum) -> new UserSearchResponse(
                rs.getLong("id"),
                rs.getString("username"),
                rs.getString("display_name"),
                rs.getString("role"),
                rs.getString("status")
            ),
            currentUsername, pattern, pattern, safeLimit
        );
    }
}
