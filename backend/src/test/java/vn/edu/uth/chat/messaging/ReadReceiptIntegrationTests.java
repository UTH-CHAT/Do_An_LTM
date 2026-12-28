package vn.edu.uth.chat.messaging;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;

import vn.edu.uth.chat.IntegrationTest;
import vn.edu.uth.chat.TestAccounts;
import vn.edu.uth.chat.messaging.MessagePersistenceService.MarkReadResult;
import vn.edu.uth.chat.user.User;
import vn.edu.uth.chat.user.UserRepository;

/** Kiểm thử {@link MessagePersistenceService#markRead} trên MySQL thật (Testcontainers). */
class ReadReceiptIntegrationTests extends IntegrationTest {

	private static final long ROOM_101 = 101L;

	private static final long ROOM_103 = 103L;

	@Autowired
	MessagePersistenceService persistence;

	@Autowired
	MessageRepository messages;

	@Autowired
	UserRepository users;

	@Autowired
	PasswordEncoder passwordEncoder;

	@Autowired
	JdbcTemplate jdbc;

	User userA;

	User userB;

	User userC;

	List<Long> createdConversationIds;

	@BeforeEach
	void setup() {
		createdConversationIds = new ArrayList<>();
		userA = TestAccounts.create(users, passwordEncoder, "STUDENT", "ACTIVE").user();
		userB = TestAccounts.create(users, passwordEncoder, "STUDENT", "ACTIVE").user();
		userC = TestAccounts.create(users, passwordEncoder, "STUDENT", "ACTIVE").user();

		insertRoom(ROOM_101, "Phòng 101 (A-B)", "DIRECT", userA.getId(), userB.getId());
		insertRoom(ROOM_103, "Nhóm 103 (A-B-C)", "GROUP", userA.getId(), userB.getId(), userC.getId());
	}

	@AfterEach
	void cleanup() {
		for (Long id : createdConversationIds) {
			jdbc.update("DELETE FROM conversations WHERE id = ?", id);
		}
	}

	@Test
	void markReadNewMessageAdvancesLastReadSeqAndSetsTimestamp() {
		String msg1 = insertMessage(ROOM_101, userA.getId(), "Tin 1", 1L);
		String msg2 = insertMessage(ROOM_101, userA.getId(), "Tin 2", 2L);

		MarkReadResult first = persistence.markRead(userB.getId(), ROOM_101, msg1);
		assertThat(first).isInstanceOf(MarkReadResult.Updated.class);
		MarkReadResult.Updated updated1 = (MarkReadResult.Updated) first;
		assertThat(updated1.message().getClientMsgId()).isEqualTo(msg1);
		assertThat(updated1.recipientIds()).containsExactlyInAnyOrder(userA.getId(), userB.getId());
		assertThat(lastReadSeq(ROOM_101, userB.getId())).isEqualTo(1L);
		assertThat(lastReadAtIsNotNull(ROOM_101, userB.getId())).isTrue();

		MarkReadResult second = persistence.markRead(userB.getId(), ROOM_101, msg2);
		assertThat(second).isInstanceOf(MarkReadResult.Updated.class);
		assertThat(lastReadSeq(ROOM_101, userB.getId())).isEqualTo(2L);
	}

	@Test
	void markReadOldOrDuplicateMessageIsIdempotentAndDoesNotRegress() {
		String msg1 = insertMessage(ROOM_101, userA.getId(), "Tin 1", 1L);
		String msg2 = insertMessage(ROOM_101, userA.getId(), "Tin 2", 2L);

		assertThat(persistence.markRead(userB.getId(), ROOM_101, msg2))
			.isInstanceOf(MarkReadResult.Updated.class);
		assertThat(lastReadSeq(ROOM_101, userB.getId())).isEqualTo(2L);

		// Gửi lại đúng tin đã đọc
		assertThat(persistence.markRead(userB.getId(), ROOM_101, msg2))
			.isInstanceOf(MarkReadResult.Unchanged.class);
		assertThat(lastReadSeq(ROOM_101, userB.getId())).isEqualTo(2L);

		// Gửi lại tin cũ hơn (seq = 1 < 2)
		assertThat(persistence.markRead(userB.getId(), ROOM_101, msg1))
			.isInstanceOf(MarkReadResult.Unchanged.class);
		assertThat(lastReadSeq(ROOM_101, userB.getId())).isEqualTo(2L);
	}

	@Test
	void nonMemberAndWrongConversationAreDeniedWithoutModifyingDatabase() {
		String msg101 = insertMessage(ROOM_101, userA.getId(), "Tin riêng 101", 1L);
		String msg103 = insertMessage(ROOM_103, userA.getId(), "Tin nhóm 103", 1L);

		// Người ngoài phòng C cố đánh dấu đã đọc trong phòng 101
		assertThat(persistence.markRead(userC.getId(), ROOM_101, msg101))
			.isInstanceOf(MarkReadResult.AccessDenied.class);
		assertThat(lastReadSeq(ROOM_101, userA.getId())).isZero();
		assertThat(lastReadSeq(ROOM_101, userB.getId())).isZero();

		// Thành viên B truyền messageId thuộc phòng 103 vào phòng 101
		assertThat(persistence.markRead(userB.getId(), ROOM_101, msg103))
			.isInstanceOf(MarkReadResult.AccessDenied.class);
		assertThat(lastReadSeq(ROOM_101, userB.getId())).isZero();
		assertThat(lastReadSeq(ROOM_103, userB.getId())).isZero();
	}

	private void insertRoom(long id, String name, String type, Long... memberIds) {
		jdbc.update("INSERT INTO conversations (id, name, type) VALUES (?, ?, ?)", id, name, type);
		createdConversationIds.add(id);
		for (Long memberId : memberIds) {
			jdbc.update("INSERT INTO conversation_members (conversation_id, user_id) VALUES (?, ?)", id, memberId);
		}
	}

	private String insertMessage(long conversationId, long senderId, String content, long seq) {
		String clientMsgId = UUID.randomUUID().toString();
		messages.saveAndFlush(new Message(clientMsgId, conversationId, senderId, content,
				Instant.parse("2026-12-28T09:00:00Z"), seq));
		return clientMsgId;
	}

	private long lastReadSeq(long conversationId, long userId) {
		return jdbc.queryForObject(
				"SELECT last_read_seq FROM conversation_members WHERE conversation_id = ? AND user_id = ?",
				Long.class, conversationId, userId);
	}

	private boolean lastReadAtIsNotNull(long conversationId, long userId) {
		Integer count = jdbc.queryForObject(
				"SELECT COUNT(*) FROM conversation_members WHERE conversation_id = ? AND user_id = ? AND last_read_at IS NOT NULL",
				Integer.class, conversationId, userId);
		return count != null && count == 1;
	}
}
