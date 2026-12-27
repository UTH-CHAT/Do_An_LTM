package vn.edu.uth.chat.messaging;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.LongStream;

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
import vn.edu.uth.chat.messaging.MessageCursor.Direction;
import vn.edu.uth.chat.messaging.MessagePersistenceService.SaveResult;
import vn.edu.uth.chat.user.User;
import vn.edu.uth.chat.user.UserRepository;

class MessageHistoryTests extends IntegrationTest {

	private static final long ROOM_101 = 101L;

	private static final long ROOM_103 = 103L;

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
	MessagePersistenceService persistence;

	@Autowired
	MessageCursorCodec cursors;

	Member userA;

	Member userB;

	Member userC;

	record Member(Long id, String token) {
	}

	record Page(List<Map<String, Object>> items, String nextCursor, String resumeCursor) {
	}

	@BeforeEach
	void setup() {
		userA = createMember();
		userB = createMember();
		userC = createMember();
		insertRoom(ROOM_101, "DIRECT", userA, userB);
		insertRoom(ROOM_103, "GROUP", userA, userB, userC);
	}

	@AfterEach
	void cleanup() {
		jdbc.update("DELETE FROM conversations WHERE id IN (?, ?)", ROOM_101, ROOM_103);
	}

	@Test
	void memberReadsMessagesInContractShapeWithVietnameseAndEmoji() throws Exception {
		String text = "Chào bạn B! Tiếng Việt có dấu: ăâđêôơư 👋🎉❤️ 👨‍👩‍👧";
		String messageId = send(userA, ROOM_101, text);

		MockHttpServletResponse response = history(userB, ROOM_101, null, null);

		assertThat(response.getStatus()).isEqualTo(200);
		assertThat(response.getHeader("Cache-Control")).isEqualTo("no-store");
		assertThat(response.getHeader("X-Request-Id")).isNotBlank();
		Map<String, Object> body = parse(response);
		assertThat(body).containsOnlyKeys("items", "nextCursor", "resumeCursor");
		assertThat(body.get("nextCursor")).isNull();
		Map<String, Object> item = page(response).items().getFirst();
		assertThat(item).containsOnlyKeys("messageId", "conversationId", "senderId", "seq", "text", "sentAt")
			.containsEntry("messageId", messageId)
			.containsEntry("conversationId", "101")
			.containsEntry("senderId", userA.id().toString())
			.containsEntry("seq", "1")
			.containsEntry("text", text);
		assertThat(item.get("sentAt").toString()).matches("\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}Z");
	}

	@Test
	void emptyRoomReturnsEmptyItemsAndNullNextCursor() throws Exception {
		MockHttpServletResponse response = history(userA, ROOM_101, null, null);

		assertThat(response.getStatus()).isEqualTo(200);
		assertThat(parse(response)).containsOnlyKeys("items", "nextCursor", "resumeCursor");
		Page page = page(response);
		assertThat(page.items()).isEmpty();
		assertThat(page.nextCursor()).isNull();
		assertThat(cursors.decode(page.resumeCursor(), Direction.SYNC, userA.id(), ROOM_101))
			.contains(new MessageCursor(Direction.SYNC, userA.id(), ROOM_101, 0, 0));
	}

	@Test
	void nonMemberUnknownRoomAndLockedAccountGetTheSame403() throws Exception {
		send(userA, ROOM_101, "Bí mật của A và B");

		MockHttpServletResponse denied = history(userC, ROOM_101, null, null);
		assertError(denied, 403, "ACCESS_DENIED");
		assertThat(denied.getContentAsString(StandardCharsets.UTF_8)).doesNotContain("Bí mật");
		// C là thành viên phòng 103 nên vẫn đọc được phòng đó.
		assertThat(history(userC, ROOM_103, null, null).getStatus()).isEqualTo(200);

		assertError(history(userA, "999999", null, null), 403, "ACCESS_DENIED");
		assertError(history(userA, "9".repeat(64), null, null), 403, "ACCESS_DENIED");

		jdbc.update("UPDATE users SET status = 'LOCKED' WHERE id = ?", userA.id());
		assertError(history(userA, ROOM_101, null, null), 403, "ACCESS_DENIED");
	}

	@Test
	void missingInvalidAndRevokedTokensReturn401() throws Exception {
		assertError(send(get("/api/v1/conversations/101/messages")), 401, "AUTH_TOKEN_INVALID");
		assertError(history(new Member(userA.id(), "not-a-jwt"), ROOM_101, null, null), 401, "AUTH_TOKEN_INVALID");

		jdbc.update("UPDATE auth_sessions SET revoked_at = CURRENT_TIMESTAMP WHERE user_id = ?", userA.id());
		assertError(history(userA, ROOM_101, null, null), 401, "SESSION_REVOKED");
	}

	@Test
	void invalidLimitAndConversationIdReturn400() throws Exception {
		for (String limit : List.of("0", "-1", "101", "1000", "99999999999", "abc", "1.5", "", " 5", "+5", "0x10", "05")) {
			assertError(history(userA, ROOM_101, limit, null), 400, "INVALID_REQUEST");
		}
		assertError(send(authorized(userA, "101").param("limit", "1", "2")), 400, "INVALID_REQUEST");
		for (String id : List.of("0", "abc", "-101", "0101", "1".repeat(65))) {
			assertError(history(userA, id, null, null), 400, "INVALID_REQUEST");
		}
	}

	@Test
	void defaultLimitIs50AndMaximumIs100() throws Exception {
		insertMessages(ROOM_101, 101);

		Page byDefault = page(history(userA, ROOM_101, null, null));
		assertThat(seqs(byDefault)).isEqualTo(range(52, 101));
		assertThat(byDefault.nextCursor()).isNotNull();

		Page max = page(history(userA, ROOM_101, "100", null));
		assertThat(seqs(max)).isEqualTo(range(2, 101));
		Page last = page(history(userA, ROOM_101, "100", max.nextCursor()));
		assertThat(seqs(last)).containsExactly(1L);
		assertThat(last.nextCursor()).isNull();
	}

	@Test
	void pagesHaveNoDuplicatesOrGapsEvenWhenNewMessagesArriveInBetween() throws Exception {
		insertMessages(ROOM_101, 10);
		// Phòng khác có cùng dải seq, để chắc chắn truy vấn lọc theo phòng.
		insertMessages(ROOM_103, 10);

		List<Long> collected = new ArrayList<>();
		String cursor = null;
		int pages = 0;
		do {
			MockHttpServletResponse response = history(userA, ROOM_101, "3", cursor);
			assertThat(response.getStatus()).isEqualTo(200);
			assertThat(parse(response).containsKey("resumeCursor")).isEqualTo(cursor == null);
			Page page = page(response);
			assertThat(page.items()).allSatisfy(item -> assertThat(item).containsEntry("conversationId", "101"));
			assertThat(seqs(page)).isSorted();
			collected.addAll(0, seqs(page));
			cursor = page.nextCursor();
			pages++;
			send(userB, ROOM_101, "Tin mới đến giữa lúc đang xem trang " + pages);
		}
		while (cursor != null);

		assertThat(pages).isEqualTo(4);
		assertThat(collected).isEqualTo(range(1, 10));
	}

	@Test
	void exactlyFullLastPageHasNoNextCursor() throws Exception {
		insertMessages(ROOM_101, 2);

		Page first = page(history(userA, ROOM_101, "1", null));
		assertThat(seqs(first)).containsExactly(2L);
		Page second = page(history(userA, ROOM_101, "1", first.nextCursor()));
		assertThat(seqs(second)).containsExactly(1L);
		assertThat(second.nextCursor()).isNull();

		Page both = page(history(userA, ROOM_101, "2", null));
		assertThat(seqs(both)).containsExactly(1L, 2L);
		assertThat(both.nextCursor()).isNull();
	}

	@Test
	void resumeCursorPointsAtNewestMessageOfFirstPage() throws Exception {
		insertMessages(ROOM_101, 5);

		Page first = page(history(userA, ROOM_101, "2", null));

		assertThat(cursors.decode(first.resumeCursor(), Direction.SYNC, userA.id(), ROOM_101))
			.contains(new MessageCursor(Direction.SYNC, userA.id(), ROOM_101, 5, 5));
		assertThat(cursors.decode(first.nextCursor(), Direction.HISTORY, userA.id(), ROOM_101))
			.contains(new MessageCursor(Direction.HISTORY, userA.id(), ROOM_101, 4, 5));
	}

	@Test
	void invalidTamperedAndForeignCursorsReturn400() throws Exception {
		insertMessages(ROOM_101, 5);
		insertMessages(ROOM_103, 5);
		Page first = page(history(userA, ROOM_101, "2", null));
		String cursor = first.nextCursor();
		String tampered = (cursor.charAt(0) == 'A' ? 'B' : 'A') + cursor.substring(1);

		for (String bad : List.of("", "abc", "a.b", tampered, cursor + "x", "a".repeat(2049), first.resumeCursor())) {
			assertError(history(userA, ROOM_101, "2", bad), 400, "INVALID_REQUEST");
		}
		// A ở cả hai phòng nhưng cursor phòng 101 không dùng được cho phòng 103.
		assertError(history(userA, ROOM_103, "2", cursor), 400, "INVALID_REQUEST");
		// B cùng phòng với A nhưng không dùng được cursor của A.
		assertError(history(userB, ROOM_101, "2", cursor), 400, "INVALID_REQUEST");
		// C ngoài phòng: kiểm quyền trước, dù cursor đúng hay sai.
		assertError(history(userC, ROOM_101, "2", cursor), 403, "ACCESS_DENIED");
		assertError(history(userC, ROOM_101, "2", "abc"), 403, "ACCESS_DENIED");
	}

	@Test
	void memberRemovedBetweenPagesLosesAccessImmediately() throws Exception {
		insertMessages(ROOM_101, 5);
		String cursor = page(history(userB, ROOM_101, "2", null)).nextCursor();
		assertThat(history(userB, ROOM_101, "2", cursor).getStatus()).isEqualTo(200);

		jdbc.update("DELETE FROM conversation_members WHERE conversation_id = ? AND user_id = ?", ROOM_101, userB.id());

		assertError(history(userB, ROOM_101, "2", cursor), 403, "ACCESS_DENIED");
	}

	private Member createMember() {
		User user = TestAccounts.create(users, passwordEncoder, "STUDENT", "ACTIVE").user();
		Instant now = Instant.now();
		JwtClaimsSet claims = JwtClaimsSet.builder()
			.subject(user.getId().toString())
			.claim("sid", TestSessions.create(jdbc, user.getId()))
			.issuedAt(now)
			.expiresAt(now.plusSeconds(300))
			.build();
		String token = jwtEncoder.encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), claims))
			.getTokenValue();
		return new Member(user.getId(), token);
	}

	private void insertRoom(long id, String type, Member... members) {
		jdbc.update("INSERT INTO conversations (id, name, type) VALUES (?, ?, ?)", id, "Phòng " + id, type);
		for (Member member : members) {
			jdbc.update("INSERT INTO conversation_members (conversation_id, user_id) VALUES (?, ?)", id, member.id());
		}
	}

	private void insertMessages(long roomId, int count) {
		for (int i = 1; i <= count; i++) {
			send(userA, roomId, "Tin " + i);
		}
	}

	/** Lưu tin qua đúng đường mà WebSocket dùng. */
	private String send(Member sender, long roomId, String text) {
		String messageId = UUID.randomUUID().toString();
		assertThat(persistence.saveMessage(sender.id(), roomId, messageId, text)).isInstanceOf(SaveResult.Saved.class);
		return messageId;
	}

	private MockHttpServletResponse history(Member reader, long roomId, String limit, String cursor) throws Exception {
		return history(reader, Long.toString(roomId), limit, cursor);
	}

	private MockHttpServletResponse history(Member reader, String roomId, String limit, String cursor)
			throws Exception {
		MockHttpServletRequestBuilder request = authorized(reader, roomId);
		if (limit != null) {
			request.param("limit", limit);
		}
		if (cursor != null) {
			request.param("beforeCursor", cursor);
		}
		return send(request);
	}

	private static MockHttpServletRequestBuilder authorized(Member reader, String roomId) {
		return get("/api/v1/conversations/{id}/messages", roomId).header("Authorization", "Bearer " + reader.token());
	}

	private MockHttpServletResponse send(MockHttpServletRequestBuilder request) throws Exception {
		return mvc.perform(request).andReturn().getResponse();
	}

	private Map<String, Object> parse(MockHttpServletResponse response) throws Exception {
		return json.readValue(response.getContentAsString(StandardCharsets.UTF_8), new TypeReference<>() {
		});
	}

	private Page page(MockHttpServletResponse response) throws Exception {
		assertThat(response.getStatus()).isEqualTo(200);
		return json.readValue(response.getContentAsString(StandardCharsets.UTF_8), Page.class);
	}

	private void assertError(MockHttpServletResponse response, int status, String code) throws Exception {
		assertThat(response.getStatus()).isEqualTo(status);
		assertThat(response.getHeader("Cache-Control")).contains("no-store");
		assertThat(parse(response)).containsOnlyKeys("code", "message", "requestId").containsEntry("code", code);
	}

	private static List<Long> seqs(Page page) {
		return page.items().stream().map(item -> Long.valueOf(item.get("seq").toString())).toList();
	}

	private static List<Long> range(long from, long to) {
		return LongStream.rangeClosed(from, to).boxed().toList();
	}
}
