package vn.edu.uth.chat.conversation;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;
import vn.edu.uth.chat.IntegrationTest;
import vn.edu.uth.chat.TestAccounts;
import vn.edu.uth.chat.TestSessions;
import vn.edu.uth.chat.messaging.Message;
import vn.edu.uth.chat.messaging.MessageRepository;
import vn.edu.uth.chat.user.User;
import vn.edu.uth.chat.user.UserRepository;

class ConversationListTests extends IntegrationTest {

	private static final long ROOM_101 = 101L;

	private static final long ROOM_103 = 103L;

	private static final long ROOM_104 = 104L;

	@Autowired
	MockMvc mvc;

	@Autowired
	JsonMapper json;

	@Autowired
	UserRepository users;

	@Autowired
	PasswordEncoder passwordEncoder;

	@Autowired
	JwtEncoder jwtEncoder;

	@Autowired
	JdbcTemplate jdbc;

	@Autowired
	MessageRepository messages;

	User userA;

	User userB;

	User userC;

	User userD;

	String sidA;

	String sidC;

	String sidD;

	List<Long> createdConversationIds;

	@BeforeEach
	void setup() {
		createdConversationIds = new ArrayList<>();
		userA = createUser("STUDENT", "Sinh viên A");
		userB = createUser("STUDENT", "Sinh viên B");
		userC = createUser("STUDENT", "Sinh viên C");
		userD = createUser("ADMIN", "Quản trị viên D");

		sidA = TestSessions.create(jdbc, userA.getId());
		sidC = TestSessions.create(jdbc, userC.getId());
		sidD = TestSessions.create(jdbc, userD.getId());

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
	void missingTokenReturns401() throws Exception {
		assertUnauthorized(send(get("/api/v1/conversations")), "AUTH_TOKEN_INVALID");
	}

	@Test
	void malformedExpiredAndRevokedTokensReturn401() throws Exception {
		assertUnauthorized(getConversations("not-a-jwt"), "AUTH_TOKEN_INVALID");
		assertUnauthorized(getConversations(token(userA.getId(), sidA, Instant.now().minusSeconds(2))),
				"ACCESS_TOKEN_EXPIRED");

		jdbc.update("UPDATE auth_sessions SET revoked_at = CURRENT_TIMESTAMP WHERE id = ?", sidA);
		assertUnauthorized(getConversations(validToken(userA.getId(), sidA)), "SESSION_REVOKED");
	}

	@Test
	void lockedAccountReturns403SessionUnavailable() throws Exception {
		jdbc.update("UPDATE users SET status = 'LOCKED' WHERE id = ?", userA.getId());
		MockHttpServletResponse response = getConversations(validToken(userA.getId(), sidA));
		assertThat(response.getStatus()).isEqualTo(403);
		assertThat(parse(response)).containsOnlyKeys("code", "message", "requestId")
			.containsEntry("code", "SESSION_UNAVAILABLE");
	}

	@Test
	@SuppressWarnings("unchecked")
	void userASeesRooms101And103AndUserCOnlySees103() throws Exception {
		MockHttpServletResponse resA = getConversations(validToken(userA.getId(), sidA));
		assertThat(resA.getStatus()).isEqualTo(200);
		assertThat(resA.getHeader("Cache-Control")).isEqualTo("no-store");

		Map<String, Object> bodyA = parse(resA);
		assertThat(bodyA).containsOnlyKeys("items");
		List<Map<String, Object>> itemsA = (List<Map<String, Object>>) bodyA.get("items");
		assertThat(itemsA).hasSize(2);
		assertThat(itemsA).extracting(item -> item.get("id")).containsExactly("101", "103");

		Map<String, Object> room101 = itemsA.get(0);
		assertThat(room101).containsOnlyKeys("id", "name", "type", "members", "lastMessage", "unreadCount");
		assertThat(room101.get("name")).isEqualTo("Phòng 101 (A-B)");
		assertThat(room101.get("type")).isEqualTo("DIRECT");
		assertThat(room101.get("lastMessage")).isNull();
		assertThat(room101.get("unreadCount")).isEqualTo(0);
		List<Map<String, Object>> members101 = (List<Map<String, Object>>) room101.get("members");
		assertThat(members101).extracting(m -> m.get("id"))
			.containsExactly(userA.getId().toString(), userB.getId().toString());
		assertThat(members101.get(0)).containsOnlyKeys("id", "identifier", "displayName", "lastReadSeq")
			.containsEntry("identifier", userA.getUsername())
			.containsEntry("displayName", "Sinh viên A")
			.containsEntry("lastReadSeq", "0");

		Map<String, Object> room103ForA = itemsA.get(1);
		assertThat(room103ForA.get("type")).isEqualTo("GROUP");
		assertThat((List<Map<String, Object>>) room103ForA.get("members")).extracting(m -> m.get("id"))
			.containsExactly(userA.getId().toString(), userB.getId().toString(), userC.getId().toString());

		MockHttpServletResponse resC = getConversations(validToken(userC.getId(), sidC));
		assertThat(resC.getStatus()).isEqualTo(200);
		List<Map<String, Object>> itemsC = (List<Map<String, Object>>) parse(resC).get("items");
		assertThat(itemsC).hasSize(1);
		assertThat(itemsC.get(0)).containsEntry("id", "103").containsEntry("name", "Nhóm 103 (A-B-C)");
		assertThat(itemsC.get(0)).containsKey("lastMessage");
		assertThat(itemsC.get(0).get("lastMessage")).isNull();
	}

	@Test
	@SuppressWarnings("unchecked")
	void userWithoutConversationsGetsEmptyItems() throws Exception {
		MockHttpServletResponse response = getConversations(validToken(userD.getId(), sidD));
		assertThat(response.getStatus()).isEqualTo(200);
		Map<String, Object> body = parse(response);
		assertThat(body).containsOnlyKeys("items");
		assertThat((List<Map<String, Object>>) body.get("items")).isEmpty();
	}

	@Test
	@SuppressWarnings("unchecked")
	void returnsLatestMessageAndSortsRoomsByLatestActivity() throws Exception {
		insertRoom(ROOM_104, null, "GROUP", userA.getId(), userB.getId());

		Instant t1 = Instant.parse("2026-12-26T08:00:00Z");
		Instant t2 = Instant.parse("2026-12-26T09:00:00Z");
		Instant t3 = Instant.parse("2026-12-26T09:00:00Z");

		insertMessage(ROOM_101, userA.getId(), "Tin cũ 101", t1);
		String latest101Id = insertMessage(ROOM_101, userB.getId(), "Tin mới 101", t1.plusSeconds(30));

		insertMessage(ROOM_103, userA.getId(), "Tin đầu tiên cùng giây", t2);
		String latest103Id = insertMessage(ROOM_103, userC.getId(), "Xin chào cả nhóm 🚀", t3);

		MockHttpServletResponse response = getConversations(validToken(userA.getId(), sidA));
		assertThat(response.getStatus()).isEqualTo(200);

		List<Map<String, Object>> items = (List<Map<String, Object>>) parse(response).get("items");
		assertThat(items).extracting(item -> item.get("id")).containsExactly("103", "101", "104");

		Map<String, Object> last103 = (Map<String, Object>) items.get(0).get("lastMessage");
		assertThat(last103).containsOnlyKeys("messageId", "senderId", "senderDisplayName", "text", "sentAt")
			.containsEntry("messageId", latest103Id)
			.containsEntry("senderId", userC.getId().toString())
			.containsEntry("senderDisplayName", "Sinh viên C")
			.containsEntry("text", "Xin chào cả nhóm 🚀")
			.containsEntry("sentAt", "2026-12-26T09:00:00Z");

		Map<String, Object> last101 = (Map<String, Object>) items.get(1).get("lastMessage");
		assertThat(last101).containsEntry("messageId", latest101Id)
			.containsEntry("senderId", userB.getId().toString())
			.containsEntry("senderDisplayName", "Sinh viên B")
			.containsEntry("text", "Tin mới 101")
			.containsEntry("sentAt", "2026-12-26T08:00:30Z");

		Map<String, Object> room104 = items.get(2);
		assertThat(room104).containsKey("name").containsKey("lastMessage");
		assertThat(room104.get("name")).isNull();
		assertThat(room104.get("lastMessage")).isNull();
	}

	@Test
	@SuppressWarnings("unchecked")
	void unreadCountIgnoresOwnMessagesAndUpdatesAfterLastReadSeqAdvances() throws Exception {
		String sidB = TestSessions.create(jdbc, userB.getId());
		Instant t = Instant.parse("2026-12-26T08:00:00Z");

		insertMessage(ROOM_101, userA.getId(), "Tin 1 từ A", t);
		insertMessage(ROOM_101, userA.getId(), "Tin 2 từ A", t.plusSeconds(1));
		insertMessage(ROOM_101, userB.getId(), "Tin tự gửi của B", t.plusSeconds(2));

		// B chưa đọc gì: thấy 2 tin chưa đọc từ A (không tính tin tự gửi của B).
		MockHttpServletResponse resB1 = getConversations(validToken(userB.getId(), sidB));
		assertThat(resB1.getStatus()).isEqualTo(200);
		List<Map<String, Object>> itemsB1 = (List<Map<String, Object>>) parse(resB1).get("items");
		assertThat(itemsB1.get(0)).containsEntry("id", "101").containsEntry("unreadCount", 2);
		assertThat(itemsB1.get(1)).containsEntry("id", "103").containsEntry("unreadCount", 0);

		// B đọc tới tin seq = 1: còn lại 1 tin chưa đọc (seq = 2) và mốc đã đọc của B là "1".
		jdbc.update("UPDATE conversation_members SET last_read_seq = 1 WHERE conversation_id = ? AND user_id = ?",
				ROOM_101, userB.getId());
		MockHttpServletResponse resB2 = getConversations(validToken(userB.getId(), sidB));
		List<Map<String, Object>> itemsB2 = (List<Map<String, Object>>) parse(resB2).get("items");
		assertThat(itemsB2.get(0)).containsEntry("id", "101").containsEntry("unreadCount", 1);
		List<Map<String, Object>> membersB2 = (List<Map<String, Object>>) itemsB2.get(0).get("members");
		assertThat(membersB2.get(1)).containsEntry("id", userB.getId().toString()).containsEntry("lastReadSeq", "1");

		// B đọc tới tin seq = 3: không còn tin chưa đọc và mốc đã đọc của B là "3".
		jdbc.update("UPDATE conversation_members SET last_read_seq = 3 WHERE conversation_id = ? AND user_id = ?",
				ROOM_101, userB.getId());
		MockHttpServletResponse resB3 = getConversations(validToken(userB.getId(), sidB));
		List<Map<String, Object>> itemsB3 = (List<Map<String, Object>>) parse(resB3).get("items");
		assertThat(itemsB3.get(0)).containsEntry("id", "101").containsEntry("unreadCount", 0);
		List<Map<String, Object>> membersB3 = (List<Map<String, Object>>) itemsB3.get(0).get("members");
		assertThat(membersB3.get(1)).containsEntry("id", userB.getId().toString()).containsEntry("lastReadSeq", "3");
	}

	private User createUser(String role, String displayName) {
		User created = TestAccounts.create(users, passwordEncoder, role, "ACTIVE").user();
		jdbc.update("UPDATE users SET display_name = ? WHERE id = ?", displayName, created.getId());
		return users.findById(created.getId()).orElseThrow();
	}

	private void insertRoom(long id, String name, String type, Long... memberIds) {
		jdbc.update("INSERT INTO conversations (id, name, type) VALUES (?, ?, ?)", id, name, type);
		createdConversationIds.add(id);
		for (Long memberId : memberIds) {
			jdbc.update("INSERT INTO conversation_members (conversation_id, user_id) VALUES (?, ?)", id, memberId);
		}
	}

	private String insertMessage(long conversationId, long senderId, String content, Instant createdAt) {
		String clientMsgId = UUID.randomUUID().toString();
		Long seq = jdbc.queryForObject("SELECT COALESCE(MAX(seq), 0) + 1 FROM messages WHERE conversation_id = ?",
				Long.class, conversationId);
		messages.saveAndFlush(new Message(clientMsgId, conversationId, senderId, content, createdAt, seq));
		return clientMsgId;
	}

	private String validToken(Long userId, String sid) {
		return token(userId, sid, Instant.now().plusSeconds(60));
	}

	private String token(Long userId, String sid, Instant expiresAt) {
		JwtClaimsSet claims = JwtClaimsSet.builder()
			.subject(userId.toString())
			.claim("sid", sid)
			.issuedAt(expiresAt.minusSeconds(900))
			.expiresAt(expiresAt)
			.build();
		return jwtEncoder.encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), claims))
			.getTokenValue();
	}

	private void assertUnauthorized(MockHttpServletResponse response, String code) throws Exception {
		assertThat(response.getStatus()).isEqualTo(401);
		assertThat(response.getHeader("WWW-Authenticate")).isEqualTo("Bearer");
		assertThat(parse(response)).containsOnlyKeys("code", "message", "requestId").containsEntry("code", code);
	}

	private MockHttpServletResponse getConversations(String token) throws Exception {
		return send(get("/api/v1/conversations").header("Authorization", "Bearer " + token));
	}

	private MockHttpServletResponse send(MockHttpServletRequestBuilder request) throws Exception {
		return mvc.perform(request).andReturn().getResponse();
	}

	private Map<String, Object> parse(MockHttpServletResponse response) throws Exception {
		return json.readValue(response.getContentAsString(StandardCharsets.UTF_8), new TypeReference<>() {
		});
	}
}
