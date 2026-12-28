package vn.edu.uth.chat.messaging;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import javax.sql.DataSource;

import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.MigrationVersion;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataAccessException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.mysql.MySQLContainer;

import vn.edu.uth.chat.IntegrationTest;

/** Nâng cấp một database đang ở V5 và đã có tin nhắn lên V6. Dùng database riêng trong cùng container test. */
class MessageSeqMigrationTests extends IntegrationTest {

	private static final String SCHEMA = "v6_upgrade";

	private static final String V7_SCHEMA = "v7_upgrade";

	@Autowired
	MySQLContainer mysql;

	@Test
	void v6NumbersExistingMessagesPerConversationAndSetsCounters() {
		new JdbcTemplate(dataSource(mysql.getDatabaseName())).execute("CREATE DATABASE " + SCHEMA);
		DataSource upgraded = dataSource(SCHEMA);
		JdbcTemplate jdbc = new JdbcTemplate(upgraded);
		// Gồm cả dữ liệu mẫu, giống database dev: phòng 101, 103 và tài khoản 1 đến 5.
		migrate(upgraded, "5");

		jdbc.update("INSERT INTO conversations (id, name, type) VALUES (900, 'Phòng trống', 'GROUP')");
		Long sender = jdbc.queryForObject("SELECT MIN(id) FROM users", Long.class);
		insert(jdbc, "a-late", 101, sender, "2026-12-20 10:00:05");
		insert(jdbc, "b-only", 103, sender, "2026-12-20 09:00:00");
		insert(jdbc, "a-early", 101, sender, "2026-12-20 10:00:00");
		insert(jdbc, "a-late-same-second", 101, sender, "2026-12-20 10:00:05");
		insert(jdbc, "a-no-time", 101, sender, null);

		migrate(upgraded, "6");

		assertThat(jdbc.queryForList(
				"SELECT client_msg_id FROM messages WHERE conversation_id = 101 ORDER BY seq", String.class))
			.containsExactly("a-no-time", "a-early", "a-late", "a-late-same-second");
		assertThat(jdbc.queryForList("SELECT seq FROM messages WHERE conversation_id = 101 ORDER BY seq", Long.class))
			.containsExactly(1L, 2L, 3L, 4L);
		assertThat(jdbc.queryForObject("SELECT seq FROM messages WHERE client_msg_id = 'b-only'", Long.class))
			.isEqualTo(1L);
		assertThat(jdbc.queryForList("SELECT last_seq FROM conversations ORDER BY id", Long.class))
			.containsExactly(4L, 1L, 0L);
		assertThat(jdbc.queryForObject("SELECT created_at FROM messages WHERE client_msg_id = 'a-early'", String.class))
			.startsWith("2026-12-20 10:00:00");

		assertThatThrownBy(() -> insert(jdbc, "no-seq", 101, sender, "2026-12-20 11:00:00"))
			.isInstanceOf(DataAccessException.class)
			.hasMessageContaining("'seq' doesn't have a default value");
		assertThatThrownBy(() -> jdbc.update("INSERT INTO messages (client_msg_id, conversation_id, sender_id, content, "
				+ "seq) VALUES ('dup-seq', 101, ?, 'x', 4)", sender))
			.isInstanceOf(DataIntegrityViolationException.class);
	}

	@Test
	void v7TreatsMessagesExistingBeforeMigrationAsRead() {
		new JdbcTemplate(dataSource(mysql.getDatabaseName())).execute("CREATE DATABASE " + V7_SCHEMA);
		DataSource upgraded = dataSource(V7_SCHEMA);
		JdbcTemplate jdbc = new JdbcTemplate(upgraded);
		migrate(upgraded, "5");

		Long sender = jdbc.queryForObject("SELECT MIN(id) FROM users", Long.class);
		insert(jdbc, "v7-old-1", 101, sender, "2026-12-20 10:00:00");
		insert(jdbc, "v7-old-2", 101, sender, "2026-12-20 10:00:01");

		migrate(upgraded, "6");
		migrate(upgraded, "7");

		assertThat(jdbc.queryForObject(
				"SELECT COUNT(*) FROM conversation_members cm "
					+ "JOIN conversations c ON c.id = cm.conversation_id "
					+ "WHERE cm.conversation_id = 101 AND cm.last_read_seq = c.last_seq",
				Integer.class)).isEqualTo(jdbc.queryForObject(
					"SELECT COUNT(*) FROM conversation_members WHERE conversation_id = 101", Integer.class));
		assertThat(jdbc.queryForObject(
				"SELECT last_read_seq FROM conversations c "
					+ "JOIN conversation_members cm ON cm.conversation_id = c.id "
					+ "WHERE c.id = 101 LIMIT 1",
				Long.class)).isEqualTo(2L);
	}

	private static void insert(JdbcTemplate jdbc, String messageId, long conversationId, Long sender, String createdAt) {
		jdbc.update("INSERT INTO messages (client_msg_id, conversation_id, sender_id, content, created_at) "
				+ "VALUES (?, ?, ?, 'Tin cũ 👋', ?)", messageId, conversationId, sender, createdAt);
	}

	private static void migrate(DataSource dataSource, String target) {
		Flyway.configure()
			.dataSource(dataSource)
			.locations("classpath:db/migration", "classpath:db/dev")
			.target(MigrationVersion.fromVersion(target))
			.load()
			.migrate();
	}

	/** Tài khoản root của container test, vì tài khoản thường không tạo được database mới. */
	private DataSource dataSource(String schema) {
		String url = "jdbc:mysql://" + mysql.getHost() + ":" + mysql.getMappedPort(MySQLContainer.MYSQL_PORT) + "/"
				+ schema + "?connectionTimeZone=UTC&characterEncoding=UTF-8";
		return new DriverManagerDataSource(url, "root", mysql.getPassword());
	}
}
