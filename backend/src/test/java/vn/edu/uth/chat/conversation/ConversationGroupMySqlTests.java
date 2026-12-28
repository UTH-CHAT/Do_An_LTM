package vn.edu.uth.chat.conversation;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.OptionalLong;
import java.util.UUID;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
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
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;
import vn.edu.uth.chat.IntegrationTest;
import vn.edu.uth.chat.TestAccounts;
import vn.edu.uth.chat.TestSessions;
import vn.edu.uth.chat.messaging.Message;
import vn.edu.uth.chat.messaging.MessageRepository;
import vn.edu.uth.chat.user.User;
import vn.edu.uth.chat.user.UserRepository;

class ConversationGroupMySqlTests extends IntegrationTest {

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
	ConversationService conversationService;

	@Autowired
	MessageRepository messageRepository;

	@Autowired
	PlatformTransactionManager txManager;

	User userA;
	User userB;
	User userC;

	String sidA;
	String sidB;

	List<Long> createdConversationIds;

	@BeforeEach
	void setup() {
		createdConversationIds = new ArrayList<>();
		userA = createUser("STUDENT", "Sinh viên A");
		userB = createUser("STUDENT", "Sinh viên B");
		userC = createUser("STUDENT", "Sinh viên C");

		sidA = TestSessions.create(jdbc, userA.getId());
		sidB = TestSessions.create(jdbc, userB.getId());
	}

	@AfterEach
	void cleanup() {
		for (Long id : createdConversationIds) {
			jdbc.update("DELETE FROM conversations WHERE id = ?", id);
		}
	}

	@Test
	void userACreatesGroupWithBAndC_thenBCanSendMessage() throws Exception {
		// 1. User A tạo nhóm gồm A, B, C qua REST API
		String createBody = json.writeValueAsString(Map.of(
			"name", "Nhóm Test MySQL (A-B-C)",
			"memberIds", List.of(userB.getId().toString(), userC.getId().toString())
		));

		MockHttpServletResponse createRes = send(
			post("/api/v1/conversations/group")
				.header("Authorization", "Bearer " + validToken(userA.getId(), sidA))
				.contentType(MediaType.APPLICATION_JSON)
				.content(createBody)
		);

		assertThat(createRes.getStatus()).isEqualTo(201);
		Map<String, Object> created = parse(createRes);
		String conversationIdStr = (String) created.get("id");
		assertThat(conversationIdStr).isNotBlank();
		long conversationId = Long.parseLong(conversationIdStr);
		createdConversationIds.add(conversationId);

		assertThat(created.get("type")).isEqualTo("GROUP");
		List<?> rawMembers = (List<?>) created.get("members");
		List<String> memberIds = rawMembers.stream()
			.map(m -> String.valueOf(((Map<?, ?>) m).get("id")))
			.toList();
		assertThat(memberIds).containsExactlyInAnyOrder(
			userA.getId().toString(),
			userB.getId().toString(),
			userC.getId().toString()
		);

		// 2. Kiểm tra User B là thành viên và gửi tin nhắn được vào nhóm (giống luồng MessagePersistenceService)
		assertThat(conversationService.isMember(conversationId, userB.getId())).isTrue();

		String clientMsgId = UUID.randomUUID().toString();
		String text = "Xin chào từ B trong nhóm MySQL!";
		Instant storedAt = Instant.now().truncatedTo(ChronoUnit.SECONDS);

		TransactionTemplate tx = new TransactionTemplate(txManager);
		Message saved = tx.execute(status -> {
			OptionalLong nextSeq = conversationService.allocateNextSeq(conversationId);
			assertThat(nextSeq).isPresent();
			return messageRepository.saveAndFlush(
				new Message(clientMsgId, conversationId, userB.getId(), text, storedAt, nextSeq.getAsLong())
			);
		});
		assertThat(saved.getSeq()).isEqualTo(1L);

		// 3. Xác nhận API danh sách phòng của B trả về đúng nhóm vừa tạo cùng tin nhắn cuối của B
		MockHttpServletResponse listRes = send(
			get("/api/v1/conversations")
				.header("Authorization", "Bearer " + validToken(userB.getId(), sidB))
		);
		assertThat(listRes.getStatus()).isEqualTo(200);
		List<?> items = (List<?>) parse(listRes).get("items");
		assertThat(items).hasSize(1);
		Map<?, ?> room = (Map<?, ?>) items.get(0);
		assertThat(room.get("id")).isEqualTo(conversationIdStr);
		Map<?, ?> lastMessage = (Map<?, ?>) room.get("lastMessage");
		assertThat(lastMessage.get("text")).isEqualTo(text);
		assertThat(lastMessage.get("senderId")).isEqualTo(userB.getId().toString());
	}

	private User createUser(String role, String displayName) {
		User created = TestAccounts.create(users, passwordEncoder, role, "ACTIVE").user();
		jdbc.update("UPDATE users SET display_name = ? WHERE id = ?", displayName, created.getId());
		return users.findById(created.getId()).orElseThrow();
	}

	private String validToken(Long userId, String sid) {
		Instant expiresAt = Instant.now().plusSeconds(60);
		JwtClaimsSet claims = JwtClaimsSet.builder()
			.subject(userId.toString())
			.claim("sid", sid)
			.issuedAt(expiresAt.minusSeconds(900))
			.expiresAt(expiresAt)
			.build();
		return jwtEncoder.encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), claims))
			.getTokenValue();
	}

	private MockHttpServletResponse send(MockHttpServletRequestBuilder request) throws Exception {
		return mvc.perform(request).andReturn().getResponse();
	}

	private Map<String, Object> parse(MockHttpServletResponse response) throws Exception {
		return json.readValue(response.getContentAsString(StandardCharsets.UTF_8), new TypeReference<>() {
		});
	}
}