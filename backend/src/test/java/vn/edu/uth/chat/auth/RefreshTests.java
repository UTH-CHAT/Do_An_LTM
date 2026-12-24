package vn.edu.uth.chat.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;

import jakarta.servlet.http.Cookie;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;
import vn.edu.uth.chat.IntegrationTest;
import vn.edu.uth.chat.TestAccounts;
import vn.edu.uth.chat.TestAccounts.Account;
import vn.edu.uth.chat.user.UserRepository;

class RefreshTests extends IntegrationTest {

	private static final String REFRESH = "/api/v1/auth/refresh";

	private static final String LOGOUT = "/api/v1/auth/logout";

	private static final String COOKIE = "__Host-uth_refresh";

	/** Khớp cors-allowed-origins trong application-test.yml. */
	private static final String WEB_ORIGIN = "https://web.example.test";

	@Autowired
	MockMvc mvc;

	@Autowired
	JsonMapper json;

	@Autowired
	UserRepository users;

	@Autowired
	PasswordEncoder encoder;

	@Autowired
	JwtDecoder jwtDecoder;

	@Autowired
	JdbcTemplate jdbc;

	@Autowired
	AuthSessionService sessionService;

	@Autowired
	AuthSessionRepository sessionRepository;

	@Autowired
	PlatformTransactionManager transactionManager;

	Account account;

	/** Số lần login của account, cũng là số phiên phải có trong DB. */
	int logins;

	@BeforeEach
	void createAccount() {
		account = TestAccounts.create(users, encoder, "STUDENT", "ACTIVE");
	}

	// ---- Thành công ----

	@Test
	void mobileRefreshReturnsNewPairAndKeepsSession() throws Exception {
		Session old = login("mobile", false);
		MockHttpServletResponse response = send(mobile(REFRESH, old.refreshToken()));

		assertThat(response.getHeader("Set-Cookie")).isNull();
		Map<String, Object> body = assertRefreshed(response, old);
		assertThat(body).containsOnlyKeys("accessToken", "tokenType", "expiresIn", "refreshToken", "sessionExpiresAt",
				"sessionScope");
		assertThat(body.get("refreshToken").toString()).hasSize(43).isNotEqualTo(old.refreshToken());
	}

	@Test
	void webRefreshReturnsNewTokenOnlyInSessionCookie() throws Exception {
		Session old = login("web", false);
		MockHttpServletResponse response = send(web(REFRESH, old.refreshToken()));

		assertThat(assertRefreshed(response, old)).containsOnlyKeys("accessToken", "tokenType", "expiresIn",
				"sessionExpiresAt", "sessionScope");
		assertThat(response.getHeader("Set-Cookie")).startsWith(COOKIE + "=")
			.contains("Path=/", "Secure", "HttpOnly", "SameSite=Lax")
			.doesNotContain("Domain", "Max-Age", "Expires");

		// Cookie mới phải là token thật dùng tiếp được, cookie cũ thì không.
		String newCookie = response.getCookie(COOKIE).getValue();
		assertThat(newCookie).hasSize(43).isNotEqualTo(old.refreshToken());
		assertInvalid(web(REFRESH, old.refreshToken()));
		assertRefreshed(send(web(REFRESH, newCookie)), old);
	}

	@Test
	void rememberMeCookieLivesOnlyForTheRestOfTheSession() throws Exception {
		Session old = login("web", true);
		expireSessionIn(3600);
		MockHttpServletResponse response = send(web(REFRESH, old.refreshToken()));
		assertThat(response.getStatus()).isEqualTo(200);
		assertThat(response.getCookie(COOKIE).getMaxAge()).isBetween(3590, 3601);
	}

	@Test
	void manyRoundsKeepWorkingAndEveryOldTokenIsDead() throws Exception {
		Session session = login("mobile", false);
		List<String> usedTokens = new ArrayList<>();
		String token = session.refreshToken();
		for (int i = 0; i < 4; i++) {
			usedTokens.add(token);
			token = assertRefreshed(send(mobile(REFRESH, token)), session).get("refreshToken").toString();
		}
		for (String used : usedTokens) {
			assertInvalid(mobile(REFRESH, used));
		}
		// Dùng lại token cũ không làm hỏng token hiện hành.
		assertRefreshed(send(mobile(REFRESH, token)), session);
	}

	@Test
	void databaseKeepsOnlyTheNewHash() throws Exception {
		Session old = login("mobile", false);
		String token = parse(send(mobile(REFRESH, old.refreshToken()))).get("refreshToken").toString();
		assertThat(jdbc.queryForObject(
				"SELECT COUNT(*) FROM auth_sessions WHERE user_id = ? AND refresh_token_hash = SHA2(?, 256)",
				Integer.class, userId(), token)).isEqualTo(1);
	}

	@Test
	void accessTokenNeverOutlivesTheSession() throws Exception {
		Session old = login("mobile", false);
		expireSessionIn(60);
		Map<String, Object> body = parse(send(mobile(REFRESH, old.refreshToken())));

		Jwt jwt = jwtDecoder.decode(body.get("accessToken").toString());
		assertThat(jwt.getExpiresAt()).isEqualTo(Instant.parse(body.get("sessionExpiresAt").toString()));
		int expiresIn = (Integer) body.get("expiresIn");
		assertThat(expiresIn).isBetween(50, 61);
		assertThat(Duration.between(jwt.getIssuedAt(), jwt.getExpiresAt())).isEqualTo(Duration.ofSeconds(expiresIn));
	}

	// ---- Chạy cùng lúc ----

	@Test
	void concurrentRefreshesGiveExactlyOneSuccess() throws Exception {
		Session session = login("mobile", false);
		String token = session.refreshToken();
		try (ExecutorService pool = Executors.newFixedThreadPool(2)) {
			for (int round = 0; round < 10; round++) {
				CyclicBarrier start = new CyclicBarrier(2);
				String current = token;
				List<Future<MockHttpServletResponse>> futures = new ArrayList<>();
				for (int i = 0; i < 2; i++) {
					futures.add(pool.submit(() -> {
						start.await(10, TimeUnit.SECONDS);
						return send(mobile(REFRESH, current));
					}));
				}
				List<Integer> statuses = new ArrayList<>();
				for (Future<MockHttpServletResponse> future : futures) {
					MockHttpServletResponse response = future.get(10, TimeUnit.SECONDS);
					statuses.add(response.getStatus());
					Map<String, Object> body = parse(response);
					if (response.getStatus() == 200) {
						token = body.get("refreshToken").toString();
					}
					else {
						assertThat(body).containsEntry("code", "REFRESH_TOKEN_INVALID");
					}
				}
				assertThat(statuses).containsExactlyInAnyOrder(200, 401);
			}
		}
		assertRefreshed(send(mobile(REFRESH, token)), session);
	}

	/** Request thua cuộc đã đọc thấy phiên hợp lệ từ trước vẫn không xoay được. */
	@Test
	void sameTokenCanBeRotatedOnlyOnce() throws Exception {
		String token = login("mobile", false).refreshToken();
		assertThat(sessionService.rotate(token, "moi-1", Instant.now())).isTrue();
		assertThat(sessionService.rotate(token, "moi-2", Instant.now())).isFalse();
	}

	@Test
	void rotateItselfRefusesRevokedOrExpiredSession() throws Exception {
		String revoked = login("mobile", false).refreshToken();
		sessionService.revoke(revoked);
		assertThat(sessionService.rotate(revoked, "moi-3", Instant.now())).isFalse();
		account = TestAccounts.create(users, encoder, "STUDENT", "ACTIVE");
		String expired = login("mobile", false).refreshToken();
		expireSessionIn(-5);
		assertThat(sessionService.rotate(expired, "moi-4", Instant.now())).isFalse();
	}

	/**
	 * Ép đúng thứ tự: logout tìm thấy phiên -> refresh xoay token và commit -> logout mới thu hồi.
	 * Chạy trên MySQL thật; chỉ bọc bước "tìm phiên" của logout để refresh luôn chen vào ngay sau đó.
	 */
	@Test
	void logoutThatAlreadyFoundTheSessionAlsoKillsTheRotatedToken() throws Exception {
		Session old = login("mobile", false);
		AtomicReference<MockHttpServletResponse> refreshed = new AtomicReference<>();
		AuthSessionRepository pausing = mock(AuthSessionRepository.class);
		when(pausing.findByRefreshTokenHash(any())).thenAnswer(call -> {
			Optional<AuthSession> found = sessionRepository.findByRefreshTokenHash(call.getArgument(0));
			assertThat(found).isPresent();
			// Luồng khác, để refresh có transaction riêng và commit trước khi logout đi tiếp.
			try (ExecutorService other = Executors.newSingleThreadExecutor()) {
				refreshed.set(other.submit(() -> send(mobile(REFRESH, old.refreshToken()))).get(10, TimeUnit.SECONDS));
			}
			return found;
		});
		doAnswer(call -> {
			sessionRepository.revokeById(call.getArgument(0), call.getArgument(1));
			return null;
		}).when(pausing).revokeById(any(), any());

		// Service tự tạo không có proxy @Transactional, nên mở transaction ở đây như bản thật.
		new TransactionTemplate(transactionManager)
			.executeWithoutResult(status -> new AuthSessionService(pausing).revoke(old.refreshToken()));

		assertThat(refreshed.get().getStatus()).isEqualTo(200);
		Map<String, Object> body = parse(refreshed.get());
		assertInvalid(mobile(REFRESH, body.get("refreshToken").toString()));
		assertMe(body.get("accessToken").toString(), 401, "SESSION_REVOKED");
	}

	/** Contract chấp nhận: 204 không chứng minh phiên đã bị thu hồi. Client phải logout bằng token mới. */
	@Test
	void logoutWithAlreadyRotatedTokenLeavesSessionAlive() throws Exception {
		Session session = login("mobile", false);
		String token = parse(send(mobile(REFRESH, session.refreshToken()))).get("refreshToken").toString();
		assertThat(send(mobile(LOGOUT, session.refreshToken())).getStatus()).isEqualTo(204);
		assertRefreshed(send(mobile(REFRESH, token)), session);
	}

	// ---- 401 REFRESH_TOKEN_INVALID ----

	@Test
	void missingUnknownOrWrongKindOfTokenIsInvalid() throws Exception {
		Session session = login("mobile", false);
		assertInvalid(request(REFRESH, "mobile"));
		assertInvalid(mobile(REFRESH, ""));
		assertInvalid(mobile(REFRESH, "token-la"));
		assertInvalid(mobile(REFRESH, session.accessToken()));
		assertInvalid(request(REFRESH, "web").header("Origin", WEB_ORIGIN));
		assertInvalid(web(REFRESH, "token-la"));
		assertRefreshed(send(mobile(REFRESH, session.refreshToken())), session);
	}

	@Test
	void loggedOutSessionIsInvalid() throws Exception {
		Session session = login("mobile", false);
		send(mobile(LOGOUT, session.refreshToken()));
		assertInvalid(mobile(REFRESH, session.refreshToken()));
	}

	@Test
	void expiredSessionIsInvalid() throws Exception {
		Session session = login("mobile", false);
		expireSessionIn(-5);
		assertInvalid(mobile(REFRESH, session.refreshToken()));
	}

	@Test
	void lockedAccountLosesTheSessionForever() throws Exception {
		Session session = login("mobile", false);
		setStatus("LOCKED");
		assertInvalid(mobile(REFRESH, session.refreshToken()));
		setStatus("ACTIVE");
		assertInvalid(mobile(REFRESH, session.refreshToken()));
		assertMe(session.accessToken(), 401, "SESSION_REVOKED");
	}

	// ---- 403, 400: phiên phải còn nguyên ----

	@Test
	void wrongOriginIs403() throws Exception {
		Session web = login("web", false);
		Session mobile = login("mobile", false);
		Cookie cookie = new Cookie(COOKIE, web.refreshToken());
		assertError(request(REFRESH, "web").cookie(cookie), 403, "ORIGIN_NOT_ALLOWED");
		assertError(request(REFRESH, "web").cookie(cookie).header("Origin", "http://localhost"), 403,
				"ORIGIN_NOT_ALLOWED");
		assertError(mobile(REFRESH, mobile.refreshToken()).header("Origin", WEB_ORIGIN), 403, "ORIGIN_NOT_ALLOWED");
		// Lỗi kép: Origin được xét trước việc trộn kênh.
		assertError(mobile(REFRESH, mobile.refreshToken()).cookie(cookie).header("Origin", WEB_ORIGIN), 403,
				"ORIGIN_NOT_ALLOWED");
		// Origin lạ bị CorsFilter chặn trước controller.
		assertThat(send(request(REFRESH, "web").cookie(cookie).header("Origin", "https://la.example")).getStatus())
			.isEqualTo(403);
		assertRefreshed(send(web(REFRESH, web.refreshToken())), web);
		assertRefreshed(send(mobile(REFRESH, mobile.refreshToken())), mobile);
	}

	@Test
	void mixedChannelsAre400() throws Exception {
		Session web = login("web", false);
		Session mobile = login("mobile", false);
		assertError(mobile(REFRESH, mobile.refreshToken()).cookie(new Cookie(COOKIE, web.refreshToken())), 400,
				"INVALID_REQUEST");
		assertError(web(REFRESH, web.refreshToken()).header("Authorization", "Bearer " + mobile.refreshToken()), 400,
				"INVALID_REQUEST");
		assertRefreshed(send(web(REFRESH, web.refreshToken())), web);
		assertRefreshed(send(mobile(REFRESH, mobile.refreshToken()).cookie(new Cookie("theme", "dark"))), mobile);
	}

	@Test
	void clientAndScopeHeadersAreValidated() throws Exception {
		Session session = login("mobile", false);
		assertError(post(REFRESH).header("Authorization", "Bearer " + session.refreshToken()), 400, "INVALID_REQUEST");
		assertError(request(REFRESH, "desktop"), 400, "INVALID_REQUEST");
		assertError(mobile(REFRESH, session.refreshToken()).header("X-Auth-Scope", "khac"), 400, "INVALID_REQUEST");
		// Header không nâng quyền: chưa có phiên maintenance nên bị từ chối, phiên thường không đổi.
		assertInvalid(mobile(REFRESH, session.refreshToken()).header("X-Auth-Scope", "maintenance"));
		assertRefreshed(send(mobile(REFRESH, session.refreshToken()).header("X-Auth-Scope", "standard")), session);
	}

	@Test
	void onlyPostRefreshIsPublic() throws Exception {
		assertError(get(REFRESH), 401, "AUTH_TOKEN_INVALID");
		assertError(post(REFRESH + "/khac"), 401, "AUTH_TOKEN_INVALID");
	}

	// ---- Hàm phụ ----

	private record Session(String accessToken, String refreshToken, String sessionExpiresAt) {
	}

	private Session login(String client, boolean rememberMe) throws Exception {
		MockHttpServletResponse response = send(request("/api/v1/auth/login", client)
			.contentType(MediaType.APPLICATION_JSON)
			.content(json.writeValueAsString(Map.of("identifier", account.user().getUsername(), "password",
					account.password(), "rememberMe", rememberMe))));
		assertThat(response.getStatus()).isEqualTo(200);
		logins++;
		Map<String, Object> body = parse(response);
		String refreshToken = client.equals("web") ? response.getCookie(COOKIE).getValue()
				: body.get("refreshToken").toString();
		return new Session(body.get("accessToken").toString(), refreshToken, body.get("sessionExpiresAt").toString());
	}

	private static MockHttpServletRequestBuilder request(String path, String client) {
		return post(path).header("X-Auth-Client", client);
	}

	private static MockHttpServletRequestBuilder mobile(String path, String refreshToken) {
		return request(path, "mobile").header("Authorization", "Bearer " + refreshToken);
	}

	private static MockHttpServletRequestBuilder web(String path, String refreshToken) {
		return request(path, "web").header("Origin", WEB_ORIGIN).cookie(new Cookie(COOKIE, refreshToken));
	}

	/** Refresh đúng: dùng được access mới, cùng sid, cùng hạn phiên, không tạo thêm phiên. */
	private Map<String, Object> assertRefreshed(MockHttpServletResponse response, Session old) throws Exception {
		assertThat(response.getStatus()).isEqualTo(200);
		assertThat(response.getHeader("Cache-Control")).isEqualTo("no-store");
		assertThat(response.getHeader("X-Request-Id")).isNotNull();
		Map<String, Object> body = parse(response);
		assertThat(body).containsEntry("tokenType", "Bearer")
			.containsEntry("expiresIn", 900)
			.containsEntry("sessionScope", "standard")
			.containsEntry("sessionExpiresAt", old.sessionExpiresAt());
		String accessToken = body.get("accessToken").toString();
		assertThat(accessToken).isNotEqualTo(old.accessToken());
		assertMe(accessToken, 200, null);
		String sid = jwtDecoder.decode(accessToken).getClaimAsString("sid");
		assertThat(sid).isEqualTo(jwtDecoder.decode(old.accessToken()).getClaimAsString("sid"));
		assertThat(jdbc.queryForList("SELECT id FROM auth_sessions WHERE user_id = ?", String.class, userId()))
			.contains(sid)
			.hasSize(logins);
		return body;
	}

	/** Mọi lý do phải cho phản hồi giống hệt nhau, chỉ khác requestId. */
	private void assertInvalid(MockHttpServletRequestBuilder request) throws Exception {
		MockHttpServletResponse response = send(request);
		assertThat(response.getStatus()).isEqualTo(401);
		assertThat(response.getHeader("WWW-Authenticate")).isEqualTo("Bearer");
		assertThat(response.getHeader("Cache-Control")).isEqualTo("no-store");
		assertThat(response.getHeader("Set-Cookie")).isNull();
		assertThat(parse(response)).containsOnlyKeys("code", "message", "requestId")
			.containsEntry("code", "REFRESH_TOKEN_INVALID")
			.containsEntry("message", "Thông tin làm mới phiên không hợp lệ hoặc đã hết hạn.");
	}

	private void assertError(MockHttpServletRequestBuilder request, int status, String code) throws Exception {
		MockHttpServletResponse response = send(request);
		assertThat(response.getStatus()).isEqualTo(status);
		assertThat(response.getHeader("Set-Cookie")).isNull();
		assertThat(parse(response)).containsOnlyKeys("code", "message", "requestId").containsEntry("code", code);
	}

	private void assertMe(String accessToken, int status, String code) throws Exception {
		MockHttpServletResponse response = send(
				get("/api/v1/users/me").header("Authorization", "Bearer " + accessToken));
		assertThat(response.getStatus()).isEqualTo(status);
		if (code != null) {
			assertThat(parse(response)).containsEntry("code", code);
		}
	}

	private void expireSessionIn(int seconds) {
		jdbc.update("UPDATE auth_sessions SET expires_at = TIMESTAMPADD(SECOND, ?, CURRENT_TIMESTAMP) "
				+ "WHERE user_id = ?", seconds, userId());
	}

	private void setStatus(String status) {
		jdbc.update("UPDATE users SET status = ? WHERE id = ?", status, userId());
	}

	private Long userId() {
		return account.user().getId();
	}

	private MockHttpServletResponse send(MockHttpServletRequestBuilder request) throws Exception {
		return mvc.perform(request).andReturn().getResponse();
	}

	private Map<String, Object> parse(MockHttpServletResponse response) throws Exception {
		return json.readValue(response.getContentAsString(StandardCharsets.UTF_8), new TypeReference<>() {
		});
	}
}
