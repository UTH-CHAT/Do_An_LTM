package vn.edu.uth.chat.messaging;

import static org.assertj.core.api.Assertions.assertThat;

import java.lang.reflect.Type;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.messaging.MessageHeaders;
import org.springframework.messaging.converter.AbstractMessageConverter;
import org.springframework.messaging.simp.stomp.StompFrameHandler;
import org.springframework.messaging.simp.stomp.StompHeaders;
import org.springframework.messaging.simp.stomp.StompSession;
import org.springframework.messaging.simp.stomp.StompSessionHandlerAdapter;
import org.springframework.scheduling.concurrent.ThreadPoolTaskScheduler;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.util.MimeType;
import org.springframework.web.socket.WebSocketHttpHeaders;
import org.springframework.web.socket.client.standard.StandardWebSocketClient;
import org.springframework.web.socket.messaging.WebSocketStompClient;

import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;
import vn.edu.uth.chat.TestAccounts;
import vn.edu.uth.chat.TestcontainersConfiguration;
import vn.edu.uth.chat.user.User;
import vn.edu.uth.chat.user.UserRepository;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
@Import(TestcontainersConfiguration.class)
class RealtimeWebSocketIntegrationTests {

	@LocalServerPort
	int port;

	@Autowired
	UserRepository users;

	@Autowired
	PasswordEncoder passwordEncoder;

	@Autowired
	JwtEncoder jwtEncoder;

	@Autowired
	JdbcTemplate jdbc;

	@Autowired
	JsonMapper json;

	User userA;

	User userB;

	User userC;

	@BeforeEach
	void setupRooms() {
		jdbc.update("INSERT IGNORE INTO conversations (id, name, type) VALUES (101, 'Phòng 101', 'DIRECT'), (103, 'Nhóm 103', 'GROUP')");
		userA = TestAccounts.create(users, passwordEncoder, "STUDENT", "ACTIVE").user();
		userB = TestAccounts.create(users, passwordEncoder, "STUDENT", "ACTIVE").user();
		userC = TestAccounts.create(users, passwordEncoder, "STUDENT", "ACTIVE").user();

		jdbc.update("INSERT IGNORE INTO conversation_members (conversation_id, user_id) VALUES (101, ?), (101, ?)",
				userA.getId(), userB.getId());
		jdbc.update("INSERT IGNORE INTO conversation_members (conversation_id, user_id) VALUES (103, ?), (103, ?), (103, ?)",
				userA.getId(), userB.getId(), userC.getId());
	}

	@Test
	void rejectsTokenPassedInQueryString() throws Exception {
		HttpClient client = HttpClient.newHttpClient();
		HttpRequest req = HttpRequest.newBuilder()
			.uri(URI.create("http://localhost:" + port + "/ws/v1/realtime?token=abc"))
			.GET()
			.build();
		HttpResponse<String> response = client.send(req, HttpResponse.BodyHandlers.ofString());
		assertThat(response.statusCode()).isEqualTo(400);
	}

	@Test
	void pingPongAndVietnameseEmojiSavedToDbAndDeliveredToBAndRoom101DeniesC() throws Exception {
		BlockingQueue<Map<String, Object>> inboxA = new LinkedBlockingQueue<>();
		BlockingQueue<Map<String, Object>> inboxB = new LinkedBlockingQueue<>();
		BlockingQueue<Map<String, Object>> inboxC = new LinkedBlockingQueue<>();

		WebSocketStompClient clientA = newStompClient();
		WebSocketStompClient clientB = newStompClient();
		WebSocketStompClient clientC = newStompClient();

		StompSession sessionA = connect(clientA, validToken(userA));
		StompSession sessionB = connect(clientB, validToken(userB));
		StompSession sessionC = connect(clientC, validToken(userC));

		try {
			subscribe(sessionA, inboxA);
			subscribe(sessionB, inboxB);
			subscribe(sessionC, inboxC);

			// 1. PING -> PONG
			String pingReqId = UUID.randomUUID().toString();
			sendJson(sessionA, "/app/realtime/ping", Map.of(
					"protocolVersion", "1.0",
					"type", "PING",
					"requestId", pingReqId,
					"conversationId", "_control",
					"payload", Map.of()));
			Map<String, Object> pong = await(inboxA);
			assertThat(pong).containsEntry("type", "PONG")
				.containsEntry("requestId", pingReqId)
				.containsEntry("conversationId", "_control")
				.doesNotContainKey("messageId");

			// 2. A sends Vietnamese + emoji to room 101 -> DB saved -> A gets ACK_SERVER, B gets MESSAGE
			String msgReqId = UUID.randomUUID().toString();
			String msgId = UUID.randomUUID().toString();
			String vietnameseText = "Chào bạn B! Tiếng Việt có dấu: ăâđêôơư 👋🎉❤️";
			sendJson(sessionA, "/app/realtime/messages", Map.of(
					"protocolVersion", "1.0",
					"type", "MESSAGE",
					"requestId", msgReqId,
					"messageId", msgId,
					"conversationId", "101",
					"payload", Map.of("text", vietnameseText)));

			Map<String, Object> ack = await(inboxA);
			assertThat(ack).containsEntry("type", "ACK_SERVER")
				.containsEntry("requestId", msgReqId)
				.containsEntry("messageId", msgId)
				.containsEntry("conversationId", "101");

			Map<String, Object> receivedByB = await(inboxB);
			assertThat(receivedByB).containsEntry("type", "MESSAGE")
				.containsEntry("messageId", msgId)
				.containsEntry("conversationId", "101");
			@SuppressWarnings("unchecked")
			Map<String, Object> payloadB = (Map<String, Object>) receivedByB.get("payload");
			assertThat(payloadB).containsEntry("text", vietnameseText)
				.containsEntry("senderId", userA.getId().toString());
			assertThat((String) payloadB.get("sentAt")).endsWith("Z");

			String storedText = jdbc.queryForObject(
					"SELECT content FROM messages WHERE client_msg_id = ?", String.class, msgId);
			assertThat(storedText).isEqualTo(vietnameseText);

			// 3. C sends to room 101 -> ACCESS_DENIED, nothing stored or broadcast
			String cReqId = UUID.randomUUID().toString();
			String cMsgId = UUID.randomUUID().toString();
			sendJson(sessionC, "/app/realtime/messages", Map.of(
					"protocolVersion", "1.0",
					"type", "MESSAGE",
					"requestId", cReqId,
					"messageId", cMsgId,
					"conversationId", "101",
					"payload", Map.of("text", "Tin nhắn trái phép")));

			Map<String, Object> errorC = await(inboxC);
			assertThat(errorC).containsEntry("type", "ERROR")
				.containsEntry("requestId", cReqId)
				.containsEntry("conversationId", "_control");
			@SuppressWarnings("unchecked")
			Map<String, Object> errPayload = (Map<String, Object>) errorC.get("payload");
			assertThat(errPayload).containsEntry("code", "ACCESS_DENIED").containsEntry("retryable", false);

			Integer deniedCount = jdbc.queryForObject(
					"SELECT COUNT(*) FROM messages WHERE client_msg_id = ?", Integer.class, cMsgId);
			assertThat(deniedCount).isZero();
			assertThat(inboxA.poll(200, TimeUnit.MILLISECONDS)).isNull();
			assertThat(inboxB.poll(200, TimeUnit.MILLISECONDS)).isNull();
		}
		finally {
			sessionA.disconnect();
			sessionB.disconnect();
			sessionC.disconnect();
			clientA.stop();
			clientB.stop();
			clientC.stop();
		}
	}

	private WebSocketStompClient newStompClient() {
		WebSocketStompClient client = new WebSocketStompClient(new StandardWebSocketClient());
		ThreadPoolTaskScheduler scheduler = new ThreadPoolTaskScheduler();
		scheduler.initialize();
		client.setTaskScheduler(scheduler);
		client.setMessageConverter(new AbstractMessageConverter(MimeType.valueOf("application/json")) {
			@Override
			protected boolean supports(Class<?> clazz) {
				return byte[].class.equals(clazz);
			}

			@Override
			protected Object convertFromInternal(org.springframework.messaging.Message<?> message, Class<?> targetClass,
					Object conversionHint) {
				return message.getPayload();
			}

			@Override
			protected Object convertToInternal(Object payload, MessageHeaders headers, Object conversionHint) {
				return payload;
			}
		});
		return client;
	}

	private StompSession connect(WebSocketStompClient client, String token) throws Exception {
		WebSocketHttpHeaders httpHeaders = new WebSocketHttpHeaders();
		StompHeaders stompHeaders = new StompHeaders();
		stompHeaders.setAcceptVersion("1.2");
		stompHeaders.setHost("localhost");
		stompHeaders.setHeartbeat(new long[] { 10_000, 10_000 });
		stompHeaders.add("Authorization", "Bearer " + token);
		return client.connectAsync("ws://localhost:" + port + "/ws/v1/realtime", httpHeaders, stompHeaders,
				new StompSessionHandlerAdapter() {
				})
			.get(5, TimeUnit.SECONDS);
	}

	private void subscribe(StompSession session, BlockingQueue<Map<String, Object>> inbox) {
		StompHeaders headers = new StompHeaders();
		headers.setDestination("/user/queue/realtime");
		headers.setId("realtime-1");
		headers.setAck("auto");
		session.subscribe(headers, new StompFrameHandler() {
			@Override
			public Type getPayloadType(StompHeaders headers) {
				return byte[].class;
			}

			@Override
			public void handleFrame(StompHeaders headers, Object payload) {
				byte[] bytes = (byte[]) payload;
				inbox.add(json.readValue(new String(bytes, StandardCharsets.UTF_8), new TypeReference<>() {
				}));
			}
		});
	}

	private void sendJson(StompSession session, String destination, Map<String, Object> body) {
		StompHeaders headers = new StompHeaders();
		headers.setDestination(destination);
		headers.setContentType(MimeType.valueOf("application/json"));
		session.send(headers, json.writeValueAsBytes(body));
	}

	private Map<String, Object> await(BlockingQueue<Map<String, Object>> inbox) throws InterruptedException {
		Map<String, Object> frame = inbox.poll(5, TimeUnit.SECONDS);
		assertThat(frame).as("Expected STOMP frame within 5s").isNotNull();
		return frame;
	}

	private String validToken(User user) {
		Instant now = Instant.now();
		JwtClaimsSet claims = JwtClaimsSet.builder()
			.id(UUID.randomUUID().toString())
			.subject(user.getId().toString())
			.issuedAt(now)
			.expiresAt(now.plusSeconds(300))
			.build();
		return jwtEncoder.encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), claims))
			.getTokenValue();
	}
}
