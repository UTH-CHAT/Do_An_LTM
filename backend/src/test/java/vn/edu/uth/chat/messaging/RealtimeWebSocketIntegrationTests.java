package vn.edu.uth.chat.messaging;

import static org.assertj.core.api.Assertions.assertThat;

import java.lang.reflect.Type;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.net.http.WebSocket;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.CompletionStage;
import java.util.concurrent.atomic.AtomicReference;

import jakarta.websocket.ContainerProvider;
import jakarta.websocket.WebSocketContainer;

import org.assertj.core.api.InstanceOfAssertFactories;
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
import vn.edu.uth.chat.TestSessions;
import vn.edu.uth.chat.TestcontainersConfiguration;
import vn.edu.uth.chat.conversation.ConversationService;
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

	@Autowired
	WebSocketSessionRegistry sessions;

	@Autowired
	ConversationService conversations;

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
	void expiredConnectReturnsErrorFrameBeforeSessionClose() throws Exception {
		CountDownLatch errorFrame = new CountDownLatch(1);
		AtomicReference<String> errorCode = new AtomicReference<>();
		StringBuilder frame = new StringBuilder();

		WebSocket socket = HttpClient.newHttpClient()
			.newWebSocketBuilder()
			.buildAsync(URI.create("ws://localhost:" + port + "/ws/v1/realtime"), new WebSocket.Listener() {
				@Override
				public void onOpen(WebSocket webSocket) {
					webSocket.request(1);
					webSocket.sendText("CONNECT\n"
							+ "accept-version:1.2\n"
							+ "host:localhost\n"
							+ "Authorization:Bearer "
							+ tokenWithExpiry(userA, Instant.now().minusSeconds(1)) + "\n\n\0", true);
				}

				@Override
				public CompletionStage<?> onText(WebSocket webSocket, CharSequence data, boolean last) {
					frame.append(data);
					if (last) {
						parseErrorFrame(frame.toString(), errorCode, errorFrame);
						frame.setLength(0);
					}
					webSocket.request(1);
					return null;
				}

				@Override
				public CompletionStage<?> onBinary(WebSocket webSocket, ByteBuffer data, boolean last) {
					byte[] bytes = new byte[data.remaining()];
					data.get(bytes);
					frame.append(new String(bytes, StandardCharsets.UTF_8));
					if (last) {
						parseErrorFrame(frame.toString(), errorCode, errorFrame);
						frame.setLength(0);
					}
					webSocket.request(1);
					return null;
				}
			})
			.join();

		assertThat(errorFrame.await(10, TimeUnit.SECONDS)).isTrue();
		assertThat(errorCode.get()).isEqualTo("ACCESS_TOKEN_EXPIRED");
		socket.sendClose(WebSocket.NORMAL_CLOSURE, "done");
	}

	/**
	 * Sau logout, access token chưa hết hạn cũng không mở được kết nối mới và phải trả mã SESSION_REVOKED.
	 */
	@Test
	void connectWithTokenOfLoggedOutSessionIsRejectedWithSessionRevoked() throws Exception {
		TestAccounts.Account account = TestAccounts.create(users, passwordEncoder, "STUDENT", "ACTIVE");
		HttpResponse<String> login = postAuth("login", null, json.writeValueAsString(Map.of("identifier",
				account.user().getUsername(), "password", account.password(), "rememberMe", false)));
		Map<String, Object> tokens = json.readValue(login.body(), new TypeReference<>() {
		});
		String accessToken = tokens.get("accessToken").toString();

		WebSocketStompClient client = newStompClient();
		StompSession before = connect(client, accessToken);
		assertThat(before.isConnected()).isTrue();
		before.disconnect();
		client.stop();

		assertThat(postAuth("logout", tokens.get("refreshToken").toString(), "").statusCode()).isEqualTo(204);
		assertThat(connectErrorCode(accessToken)).isEqualTo("SESSION_REVOKED");
	}

	@Test
	void logoutDisconnectsOpenSocketsOfRevokedSessionAndKeepsOtherSessionAlive() throws Exception {
		TestAccounts.Account account = TestAccounts.create(users, passwordEncoder, "STUDENT", "ACTIVE");
		Map<String, Object> session1 = json.readValue(postAuth("login", null, json.writeValueAsString(Map.of(
				"identifier", account.user().getUsername(), "password", account.password(), "rememberMe", false)))
			.body(), new TypeReference<>() {
		});
		Map<String, Object> session2 = json.readValue(postAuth("login", null, json.writeValueAsString(Map.of(
				"identifier", account.user().getUsername(), "password", account.password(), "rememberMe", false)))
			.body(), new TypeReference<>() {
		});

		RawConnectedSocket tab1 = openRawConnectedSocket(session1.get("accessToken").toString());
		RawConnectedSocket tab2 = openRawConnectedSocket(session1.get("accessToken").toString());
		WebSocketStompClient otherClient = newStompClient();
		BlockingQueue<Map<String, Object>> otherInbox = new LinkedBlockingQueue<>();
		StompSession otherSession = connect(otherClient, session2.get("accessToken").toString());

		try {
			subscribe(otherSession, otherInbox);
			TimeUnit.MILLISECONDS.sleep(200);

			assertThat(postAuth("logout", session1.get("refreshToken").toString(), "").statusCode()).isEqualTo(204);

			assertThat(tab1.errorFrame().await(5, TimeUnit.SECONDS)).isTrue();
			assertThat(tab1.errorCode().get()).isEqualTo("SESSION_REVOKED");
			assertThat(tab1.closed().await(5, TimeUnit.SECONDS)).isTrue();

			assertThat(tab2.errorFrame().await(5, TimeUnit.SECONDS)).isTrue();
			assertThat(tab2.errorCode().get()).isEqualTo("SESSION_REVOKED");
			assertThat(tab2.closed().await(5, TimeUnit.SECONDS)).isTrue();

			assertThat(otherSession.isConnected()).isTrue();
			String pingReqId = UUID.randomUUID().toString();
			sendJson(otherSession, "/app/realtime/ping", Map.of(
					"protocolVersion", "1.0",
					"type", "PING",
					"requestId", pingReqId,
					"conversationId", "_control",
					"payload", Map.of()));
			Map<String, Object> pong = await(otherInbox);
			assertThat(pong).containsEntry("type", "PONG").containsEntry("requestId", pingReqId);
		}
		finally {
			tab1.socket().abort();
			tab2.socket().abort();
			if (otherSession.isConnected()) {
				otherSession.disconnect();
			}
			otherClient.stop();
		}
	}

	private record RawConnectedSocket(WebSocket socket, CountDownLatch errorFrame, AtomicReference<String> errorCode,
			CountDownLatch closed) {
	}

	private RawConnectedSocket openRawConnectedSocket(String token) throws Exception {
		CountDownLatch connected = new CountDownLatch(1);
		CountDownLatch errorFrame = new CountDownLatch(1);
		CountDownLatch closed = new CountDownLatch(1);
		AtomicReference<String> errorCode = new AtomicReference<>();
		StringBuilder frame = new StringBuilder();
		WebSocket socket = HttpClient.newHttpClient()
			.newWebSocketBuilder()
			.buildAsync(URI.create("ws://localhost:" + port + "/ws/v1/realtime"), new WebSocket.Listener() {
				@Override
				public void onOpen(WebSocket webSocket) {
					webSocket.request(1);
					webSocket.sendText("CONNECT\naccept-version:1.2\nhost:localhost\nAuthorization:Bearer " + token
							+ "\n\n\0", true);
				}

				@Override
				public CompletionStage<?> onText(WebSocket webSocket, CharSequence data, boolean last) {
					frame.append(data);
					if (last) {
						String text = frame.toString().replace("\r\n", "\n").replace('\r', '\n');
						if (text.contains("\0")) {
							for (String item : text.split("\0")) {
								if (item.startsWith("CONNECTED\n")) {
									connected.countDown();
								}
								else if (item.startsWith("ERROR\n")) {
									parseErrorFrame(item + "\n", errorCode, errorFrame);
								}
							}
							frame.setLength(0);
						}
					}
					webSocket.request(1);
					return null;
				}

				@Override
				public CompletionStage<?> onClose(WebSocket webSocket, int statusCode, String reason) {
					closed.countDown();
					return null;
				}
			})
			.join();
		assertThat(connected.await(5, TimeUnit.SECONDS)).isTrue();
		return new RawConnectedSocket(socket, errorFrame, errorCode, closed);
	}

	private HttpResponse<String> postAuth(String action, String bearer, String body) throws Exception {
		HttpRequest.Builder request = HttpRequest.newBuilder()
			.uri(URI.create("http://localhost:" + port + "/api/v1/auth/" + action))
			.header("X-Auth-Client", "mobile")
			.header("Content-Type", "application/json")
			.POST(HttpRequest.BodyPublishers.ofString(body));
		if (bearer != null) {
			request.header("Authorization", "Bearer " + bearer);
		}
		return HttpClient.newHttpClient().send(request.build(), HttpResponse.BodyHandlers.ofString());
	}

	/** Gửi CONNECT và trả mã lỗi trong frame ERROR, hoặc null nếu 10 giây không nhận được. */
	private String connectErrorCode(String token) throws Exception {
		CountDownLatch errorFrame = new CountDownLatch(1);
		AtomicReference<String> errorCode = new AtomicReference<>();
		StringBuilder frame = new StringBuilder();
		WebSocket socket = HttpClient.newHttpClient()
			.newWebSocketBuilder()
			.buildAsync(URI.create("ws://localhost:" + port + "/ws/v1/realtime"), new WebSocket.Listener() {
				@Override
				public void onOpen(WebSocket webSocket) {
					webSocket.request(1);
					webSocket.sendText("CONNECT\naccept-version:1.2\nhost:localhost\nAuthorization:Bearer " + token
							+ "\n\n\0", true);
				}

				@Override
				public CompletionStage<?> onText(WebSocket webSocket, CharSequence data, boolean last) {
					frame.append(data);
					if (last) {
						parseErrorFrame(frame.toString(), errorCode, errorFrame);
						frame.setLength(0);
					}
					webSocket.request(1);
					return null;
				}
			})
			.join();
		errorFrame.await(10, TimeUnit.SECONDS);
		socket.abort();
		return errorCode.get();
	}

	private static void parseErrorFrame(String frame, AtomicReference<String> errorCode, CountDownLatch errorFrame) {
		String text = frame.replace("\r\n", "\n").replace('\r', '\n');
		if (!text.startsWith("ERROR\n")) {
			return;
		}
		int headersEnd = text.indexOf("\n\n");
		String headerBlock = headersEnd >= 0 ? text.substring(0, headersEnd) : text;
		for (String line : headerBlock.split("\\R")) {
			if (line.toLowerCase().startsWith(StompErrorHandler.ERROR_CODE_HEADER + ":")) {
				errorCode.set(line.substring(line.indexOf(':') + 1).trim());
				errorFrame.countDown();
				return;
			}
		}
	}

	@Test
	void forbiddenSubscribeReturnsErrorFrame() throws Exception {
		CountDownLatch errorFrame = new CountDownLatch(1);
		AtomicReference<String> errorCode = new AtomicReference<>();
		StringBuilder frame = new StringBuilder();
		AtomicReference<WebSocket> socketRef = new AtomicReference<>();

		WebSocket socket = HttpClient.newHttpClient()
			.newWebSocketBuilder()
			.buildAsync(URI.create("ws://localhost:" + port + "/ws/v1/realtime"), new WebSocket.Listener() {
				@Override
				public void onOpen(WebSocket webSocket) {
					socketRef.set(webSocket);
					webSocket.request(1);
					webSocket.sendText("CONNECT\n"
							+ "accept-version:1.2\n"
							+ "host:localhost\n"
							+ "Authorization:Bearer " + validToken(userA) + "\n\n\0", true);
				}

				@Override
				public CompletionStage<?> onText(WebSocket webSocket, CharSequence data, boolean last) {
					frame.append(data);
					if (last) {
						String text = frame.toString().replace("\r\n", "\n").replace('\r', '\n');
						if (text.contains("\0")) {
							String[] frames = text.split("\0");
							for (String item : frames) {
								if (item.startsWith("CONNECTED\n")) {
									webSocket.sendText("SUBSCRIBE\nid:bad\n"
											+ "destination:/queue/realtime\n\n\0", true);
								}
								else if (item.startsWith("ERROR\n")) {
									parseErrorFrame(item + "\n", errorCode, errorFrame);
								}
							}
							frame.setLength(0);
						}
					}
					webSocket.request(1);
					return null;
				}
			})
			.join();

		assertThat(errorFrame.await(10, TimeUnit.SECONDS)).isTrue();
		assertThat(errorCode.get()).isEqualTo("ACCESS_DENIED");
		socket.sendClose(WebSocket.NORMAL_CLOSURE, "done");
	}

	@Test
	void listenerSessionClosesAtTokenExpiryAndNoMessageIsFannedOut() throws Exception {
		WebSocketStompClient clientA = newStompClient();
		WebSocketStompClient clientB = newStompClient();
		BlockingQueue<Map<String, Object>> inboxB = new LinkedBlockingQueue<>();
		BlockingQueue<Map<String, Object>> inboxA = new LinkedBlockingQueue<>();

		StompSession sessionA = connect(clientA, validToken(userA));
		StompSession sessionB = connect(clientB,
				tokenWithExpiry(userB, Instant.now().plusSeconds(2)));

		subscribe(sessionA, inboxA);
		subscribe(sessionB, inboxB);
		TimeUnit.MILLISECONDS.sleep(250);

		assertThat(waitUntil(5, () -> !sessionB.isConnected())).isTrue();

		String requestId = UUID.randomUUID().toString();
		String messageId = UUID.randomUUID().toString();
		sendJson(sessionA, "/app/realtime/messages", Map.of(
				"protocolVersion", "1.0",
				"type", "MESSAGE",
				"requestId", requestId,
				"messageId", messageId,
				"conversationId", "101",
				"payload", Map.of("text", "Sau khi B hết hạn")));

		await(inboxA);
		assertThat(inboxB.poll(1, TimeUnit.SECONDS)).isNull();

		sessionA.disconnect();
		clientA.stop();
		clientB.stop();
	}

	@Test
	void consecutiveMessagesFromAAreReceivedByBInOrder() throws Exception {
		WebSocketStompClient clientA = newStompClient();
		WebSocketStompClient clientB = newStompClient();
		BlockingQueue<Map<String, Object>> inboxA = new LinkedBlockingQueue<>();
		BlockingQueue<Map<String, Object>> inboxB = new LinkedBlockingQueue<>();
		StompSession sessionA = connect(clientA, validToken(userA));
		StompSession sessionB = connect(clientB, validToken(userB));

		try {
			subscribe(sessionA, inboxA);
			subscribe(sessionB, inboxB);
			List<String> texts = List.of("Tin thứ nhất 🇻🇳", "Tin thứ hai 👋", "Tin thứ ba 🎉");
			for (int i = 0; i < texts.size(); i++) {
				sendJson(sessionA, "/app/realtime/messages", Map.of(
						"protocolVersion", "1.0",
						"type", "MESSAGE",
						"requestId", UUID.randomUUID().toString(),
						"messageId", UUID.randomUUID().toString(),
						"conversationId", "101",
						"payload", Map.of("text", texts.get(i))));
			}

			for (int i = 0; i < texts.size(); i++) {
				await(inboxA);
			}
			for (int i = 0; i < texts.size(); i++) {
				Map<String, Object> received = await(inboxB);
				@SuppressWarnings("unchecked")
				Map<String, Object> payload = (Map<String, Object>) received.get("payload");
				assertThat(payload).containsEntry("text", texts.get(i));
			}
		}
		finally {
			if (sessionA.isConnected()) {
				sessionA.disconnect();
			}
			if (sessionB.isConnected()) {
				sessionB.disconnect();
			}
			clientA.stop();
			clientB.stop();
		}
	}

	@Test
	void fourThousandEmojiMessageIsDeliveredWithinLargeFrameLimit() throws Exception {
		WebSocketStompClient clientA = newStompClient();
		WebSocketStompClient clientB = newStompClient();
		BlockingQueue<Map<String, Object>> inboxA = new LinkedBlockingQueue<>();
		BlockingQueue<Map<String, Object>> inboxB = new LinkedBlockingQueue<>();
		StompSession sessionA = connect(clientA, validToken(userA));
		StompSession sessionB = connect(clientB, validToken(userB));

		try {
			subscribe(sessionA, inboxA);
			subscribe(sessionB, inboxB);
			TimeUnit.MILLISECONDS.sleep(250);
			assertThat(sessions.isUserActive(userB.getId())).isTrue();
			assertThat(conversations.getMemberIds(101L)).contains(userA.getId(), userB.getId());
			String text = "😀".repeat(4_000);
			String requestId = UUID.randomUUID().toString();
			String messageId = UUID.randomUUID().toString();
			sendJson(sessionA, "/app/realtime/messages", Map.of(
					"protocolVersion", "1.0",
					"type", "MESSAGE",
					"requestId", requestId,
					"messageId", messageId,
					"conversationId", "101",
					"payload", Map.of("text", text)));

			Map<String, Object> ack = await(inboxA);
			assertThat(ack).containsEntry("type", "ACK_SERVER")
				.containsEntry("messageId", messageId);
			Map<String, Object> received = await(inboxB);
			assertThat(received).containsEntry("type", "MESSAGE")
				.containsEntry("messageId", messageId);
			@SuppressWarnings("unchecked")
			Map<String, Object> payload = (Map<String, Object>) received.get("payload");
			assertThat(payload).containsEntry("text", text);
		}
		finally {
			if (sessionA.isConnected()) {
				sessionA.disconnect();
			}
			if (sessionB.isConnected()) {
				sessionB.disconnect();
			}
			clientA.stop();
			clientB.stop();
		}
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

			// seq được cấp trong DB nhưng không gửi cho client chưa bật profile cursor-v1.
			assertThat(jdbc.queryForObject("SELECT seq FROM messages WHERE client_msg_id = ?", Long.class, msgId))
				.isPositive();
			assertThat(payloadB).containsOnlyKeys("text", "senderId", "sentAt");
			assertThat(ack.get("payload")).asInstanceOf(InstanceOfAssertFactories.MAP).containsOnlyKeys("storedAt");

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

	@Test
	void senderOtherTabAndOtherDeviceReceiveMessageWithoutDuplicateOnSendingTab() throws Exception {
		String sharedTokenA = validToken(userA);
		String otherDeviceTokenA = validToken(userA);
		String tokenB = validToken(userB);

		WebSocketStompClient tab1Client = newStompClient();
		WebSocketStompClient tab2Client = newStompClient();
		WebSocketStompClient mobileAClient = newStompClient();
		WebSocketStompClient clientB = newStompClient();

		BlockingQueue<Map<String, Object>> inboxTab1 = new LinkedBlockingQueue<>();
		BlockingQueue<Map<String, Object>> inboxTab2 = new LinkedBlockingQueue<>();
		BlockingQueue<Map<String, Object>> inboxMobileA = new LinkedBlockingQueue<>();
		BlockingQueue<Map<String, Object>> inboxB = new LinkedBlockingQueue<>();

		StompSession tab1 = connect(tab1Client, sharedTokenA);
		StompSession tab2 = connect(tab2Client, sharedTokenA);
		StompSession mobileA = connect(mobileAClient, otherDeviceTokenA);
		StompSession sessionB = connect(clientB, tokenB);

		try {
			subscribe(tab1, inboxTab1);
			subscribe(tab2, inboxTab2);
			subscribe(mobileA, inboxMobileA);
			subscribe(sessionB, inboxB);
			TimeUnit.MILLISECONDS.sleep(250);

			String reqId = UUID.randomUUID().toString();
			String msgId = UUID.randomUUID().toString();
			String text = "Đồng bộ giữa các tab của A 🚀";

			sendJson(tab1, "/app/realtime/messages", Map.of(
					"protocolVersion", "1.0",
					"type", "MESSAGE",
					"requestId", reqId,
					"messageId", msgId,
					"conversationId", "101",
					"payload", Map.of("text", text)));

			Map<String, Object> ack = await(inboxTab1);
			assertThat(ack).containsEntry("type", "ACK_SERVER")
				.containsEntry("requestId", reqId)
				.containsEntry("messageId", msgId)
				.containsEntry("conversationId", "101");

			Map<String, Object> receivedTab2 = await(inboxTab2);
			assertThat(receivedTab2).containsEntry("type", "MESSAGE")
				.containsEntry("messageId", msgId)
				.containsEntry("conversationId", "101");
			@SuppressWarnings("unchecked")
			Map<String, Object> payloadTab2 = (Map<String, Object>) receivedTab2.get("payload");
			assertThat(payloadTab2).containsEntry("text", text)
				.containsEntry("senderId", userA.getId().toString());

			Map<String, Object> receivedMobileA = await(inboxMobileA);
			assertThat(receivedMobileA).containsEntry("type", "MESSAGE")
				.containsEntry("messageId", msgId)
				.containsEntry("conversationId", "101");

			Map<String, Object> receivedB = await(inboxB);
			assertThat(receivedB).containsEntry("type", "MESSAGE")
				.containsEntry("messageId", msgId)
				.containsEntry("conversationId", "101");

			// Tab 1 (nơi gửi) không được nhận thêm MESSAGE trùng với ACK_SERVER.
			assertThat(inboxTab1.poll(300, TimeUnit.MILLISECONDS)).isNull();
			assertThat(inboxTab2.poll(200, TimeUnit.MILLISECONDS)).isNull();
			assertThat(inboxMobileA.poll(200, TimeUnit.MILLISECONDS)).isNull();
			assertThat(inboxB.poll(200, TimeUnit.MILLISECONDS)).isNull();

			// Gửi lại cùng messageId (replay): chỉ trả ACK_SERVER cho tab 1, không phát trùng cho tab 2 / mobile / B.
			String replayReqId = UUID.randomUUID().toString();
			sendJson(tab1, "/app/realtime/messages", Map.of(
					"protocolVersion", "1.0",
					"type", "MESSAGE",
					"requestId", replayReqId,
					"messageId", msgId,
					"conversationId", "101",
					"payload", Map.of("text", text)));

			Map<String, Object> replayAck = await(inboxTab1);
			assertThat(replayAck).containsEntry("type", "ACK_SERVER")
				.containsEntry("requestId", replayReqId)
				.containsEntry("messageId", msgId);
			assertThat(inboxTab2.poll(300, TimeUnit.MILLISECONDS)).isNull();
			assertThat(inboxMobileA.poll(200, TimeUnit.MILLISECONDS)).isNull();
			assertThat(inboxB.poll(200, TimeUnit.MILLISECONDS)).isNull();
		}
		finally {
			tab1.disconnect();
			tab2.disconnect();
			mobileA.disconnect();
			sessionB.disconnect();
			tab1Client.stop();
			tab2Client.stop();
			mobileAClient.stop();
			clientB.stop();
		}
	}

	private WebSocketStompClient newStompClient() {
		WebSocketContainer container = ContainerProvider.getWebSocketContainer();
		container.setDefaultMaxTextMessageBufferSize(256 * 1024);
		container.setDefaultMaxBinaryMessageBufferSize(256 * 1024);
		WebSocketStompClient client = new WebSocketStompClient(new StandardWebSocketClient(container));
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
				try {
					inbox.add(json.readValue(new String(bytes, StandardCharsets.UTF_8), new TypeReference<>() {
					}));
				}
				catch (RuntimeException ex) {
					throw new AssertionError("Failed to decode realtime frame bytes=" + bytes.length, ex);
				}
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
		return tokenWithExpiry(user, now.plusSeconds(300));
	}

	private String tokenWithExpiry(User user, Instant expiresAt) {
		Instant now = Instant.now();
		Instant issuedAt = expiresAt.isAfter(now) ? now : expiresAt.minusSeconds(60);
		JwtClaimsSet claims = JwtClaimsSet.builder()
			.id(UUID.randomUUID().toString())
			.subject(user.getId().toString())
			.claim("sid", TestSessions.create(jdbc, user.getId()))
			.issuedAt(issuedAt)
			.expiresAt(expiresAt)
			.build();
		return jwtEncoder.encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), claims))
			.getTokenValue();
	}

	private boolean waitUntil(long timeoutSeconds, java.util.concurrent.Callable<Boolean> condition) throws Exception {
		long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(timeoutSeconds);
		while (System.nanoTime() < deadline) {
			if (condition.call()) {
				return true;
			}
			TimeUnit.MILLISECONDS.sleep(50);
		}
		return false;
	}
}
