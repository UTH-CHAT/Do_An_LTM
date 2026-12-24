package vn.edu.uth.chat;

import java.util.UUID;

import org.springframework.jdbc.core.JdbcTemplate;

/** Tạo phiên đăng nhập thật trong DB cho các test tự ký access token (token cần claim {@code sid} có thật). */
public final class TestSessions {

	private TestSessions() {
	}

	/** @return sid của phiên còn hiệu lực */
	public static String create(JdbcTemplate jdbc, Long userId) {
		String sid = UUID.randomUUID().toString();
		jdbc.update("INSERT INTO auth_sessions (id, user_id, refresh_token_hash, remember_me, expires_at) "
				+ "VALUES (?, ?, SHA2(?, 256), FALSE, TIMESTAMPADD(DAY, 7, CURRENT_TIMESTAMP))", sid, userId, sid);
		return sid;
	}
}
