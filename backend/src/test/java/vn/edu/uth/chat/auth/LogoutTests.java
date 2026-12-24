package vn.edu.uth.chat.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import jakarta.servlet.http.Cookie;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;
import vn.edu.uth.chat.IntegrationTest;
import vn.edu.uth.chat.TestAccounts;
import vn.edu.uth.chat.TestAccounts.Account;
import vn.edu.uth.chat.user.UserRepository;

class LogoutTests extends IntegrationTest {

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
	JdbcTemplate jdbc;

	Account account;

	@BeforeEach
	void createAccount() {
		account = TestAccounts.create(users, encoder, "STUDENT", "ACTIVE");
	}

	// ---- Đăng xuất thành công ----

	@Test
	void mobileLogoutRevokesSessionAndCanBeRepeated() throws Exception {
		Session session = login("mobile");
		assertMe(session, 200, null);

		for (int i = 0; i < 2; i++) {
			MockHttpServletResponse response = send(mobile(session.refreshToken()));
			assertNoContent(response);
			assertThat(response.getHeader("Set-Cookie")).isNull();
			assertMe(session, 401, "SESSION_REVOKED");
		}
	}

	@Test
	void webLogoutRevokesSessionAndDeletesCookieEveryTime() throws Exception {
		Session session = login("web");
		assertMe(session, 200, null);

		for (int i = 0; i < 2; i++) {
			MockHttpServletResponse response = send(web(session.refreshToken()));
			assertNoContent(response);
			assertDeletesCookie(response);
			assertMe(session, 401, "SESSION_REVOKED");
		}
	}

	@Test
	void repeatedLogoutKeepsFirstRevocationTime() throws Exception {
		Session session = login("mobile");
		send(mobile(session.refreshToken()));
		jdbc.update("UPDATE auth_sessions SET revoked_at = '2026-01-01 00:00:00' WHERE user_id = ?", userId());
		send(mobile(session.refreshToken()));
		assertThat(jdbc.queryForObject("SELECT CAST(revoked_at AS CHAR) FROM auth_sessions WHERE user_id = ?",
				String.class, userId())).startsWith("2026-01-01 00:00:00");
	}

	@Test
	void otherSessionOfSameUserStillWorks() throws Exception {
		Session first = login("web");
		Session second = login("mobile");
		assertNoContent(send(web(first.refreshToken())));
		assertMe(first, 401, "SESSION_REVOKED");
		assertMe(second, 200, null);
	}

	@Test
	void missingOrUnknownTokenIs204() throws Exception {
		Session session = login("mobile");
		assertNoContent(send(logout("mobile")));
		assertNoContent(send(mobile("token-la")));
		assertNoContent(send(mobile("")));
		// Access token không phải refresh token nên không thu hồi được phiên.
		assertNoContent(send(mobile(session.accessToken())));
		for (MockHttpServletRequestBuilder request : List.of(logout("web").header("Origin", WEB_ORIGIN),
				web("token-la"))) {
			MockHttpServletResponse response = send(request);
			assertNoContent(response);
			assertDeletesCookie(response);
		}
		assertMe(session, 200, null);
	}

	@Test
	void bearerWithoutSpaceIsNotAToken() throws Exception {
		Session session = login("mobile");
		assertNoContent(send(logout("mobile").header("Authorization", "Bearer" + session.refreshToken())));
		assertNoContent(send(logout("mobile").header("Authorization", "Bearer")));
		assertMe(session, 200, null);
		// Tên scheme không phân biệt hoa thường.
		assertNoContent(send(logout("mobile").header("Authorization", "bearer " + session.refreshToken())));
		assertMe(session, 401, "SESSION_REVOKED");
	}

	@Test
	void concurrentLogoutsAllReturn204() throws Exception {
		Session session = login("mobile");
		// Bốn luồng chờ nhau ở đây rồi mới cùng gửi, để không chạy lần lượt.
		CyclicBarrier start = new CyclicBarrier(4);
		try (ExecutorService pool = Executors.newFixedThreadPool(4)) {
			List<Future<MockHttpServletResponse>> responses = new ArrayList<>();
			for (int i = 0; i < 4; i++) {
				responses.add(pool.submit(() -> {
					start.await(10, TimeUnit.SECONDS);
					return send(mobile(session.refreshToken()));
				}));
			}
			for (Future<MockHttpServletResponse> response : responses) {
				assertNoContent(response.get());
			}
		}
		assertMe(session, 401, "SESSION_REVOKED");
	}

	// ---- Bị từ chối: phiên phải còn nguyên ----

	@Test
	void webNeedsAllowedOrigin() throws Exception {
		Session session = login("web");
		Cookie cookie = new Cookie(COOKIE, session.refreshToken());
		assertError(logout("web").cookie(cookie), 403, "ORIGIN_NOT_ALLOWED");
		// Cùng host với server nên CorsFilter cho qua; controller vẫn chặn vì không có trong danh sách.
		assertError(logout("web").cookie(cookie).header("Origin", "http://localhost"), 403, "ORIGIN_NOT_ALLOWED");
		assertMe(session, 200, null);
	}

	/** Origin lạ bị CorsFilter của Spring chặn trước controller, nên thân lỗi không phải ApiError. */
	@Test
	void foreignOriginIsStoppedByCorsFilter() throws Exception {
		Session session = login("web");
		MockHttpServletResponse response = send(
				logout("web").cookie(new Cookie(COOKIE, session.refreshToken())).header("Origin", "https://la.example"));
		assertThat(response.getStatus()).isEqualTo(403);
		assertThat(response.getContentAsString()).isEqualTo("Invalid CORS request");
		assertThat(response.getHeader("Set-Cookie")).isNull();
		assertMe(session, 200, null);
	}

	@Test
	void mobileMustNotSendOrigin() throws Exception {
		Session session = login("mobile");
		assertError(mobile(session.refreshToken()).header("Origin", WEB_ORIGIN), 403, "ORIGIN_NOT_ALLOWED");
		assertMe(session, 200, null);
	}

	@Test
	void mixedChannelsAre400() throws Exception {
		Session web = login("web");
		Session mobile = login("mobile");
		assertError(mobile(mobile.refreshToken()).cookie(new Cookie(COOKIE, web.refreshToken())), 400,
				"INVALID_REQUEST");
		assertError(web(web.refreshToken()).header("Authorization", "Bearer " + mobile.refreshToken()), 400,
				"INVALID_REQUEST");
		assertMe(web, 200, null);
		assertMe(mobile, 200, null);
	}

	@Test
	void originIsCheckedBeforeMixedChannels() throws Exception {
		Session web = login("web");
		Session mobile = login("mobile");
		Cookie cookie = new Cookie(COOKIE, web.refreshToken());
		assertError(mobile(mobile.refreshToken()).cookie(cookie).header("Origin", WEB_ORIGIN), 403,
				"ORIGIN_NOT_ALLOWED");
		assertError(logout("web").cookie(cookie).header("Authorization", "Bearer " + mobile.refreshToken()), 403,
				"ORIGIN_NOT_ALLOWED");
		assertMe(web, 200, null);
		assertMe(mobile, 200, null);
	}

	@Test
	void unrelatedCookieIsIgnored() throws Exception {
		Session session = login("mobile");
		assertNoContent(send(mobile(session.refreshToken()).cookie(new Cookie("theme", "dark"))));
		assertMe(session, 401, "SESSION_REVOKED");
	}

	@Test
	void clientAndScopeHeadersAreValidated() throws Exception {
		Session session = login("mobile");
		assertError(post(LOGOUT).header("Authorization", "Bearer " + session.refreshToken()), 400, "INVALID_REQUEST");
		assertError(logout("desktop"), 400, "INVALID_REQUEST");
		assertError(mobile(session.refreshToken()).header("X-Auth-Scope", "khac"), 400, "INVALID_REQUEST");
		assertMe(session, 200, null);
		assertNoContent(send(mobile(session.refreshToken()).header("X-Auth-Scope", "maintenance")));
		assertMe(session, 401, "SESSION_REVOKED");
	}

	@Test
	void onlyPostLogoutIsPublic() throws Exception {
		assertError(get(LOGOUT), 401, "AUTH_TOKEN_INVALID");
		assertError(post(LOGOUT + "/khac"), 401, "AUTH_TOKEN_INVALID");
	}

	// ---- Trạng thái phiên khác ----

	@Test
	void sessionPastItsExpiryIsRejected() throws Exception {
		Session session = login("mobile");
		jdbc.update("UPDATE auth_sessions SET expires_at = TIMESTAMPADD(SECOND, -5, CURRENT_TIMESTAMP) "
				+ "WHERE user_id = ?", userId());
		assertMe(session, 401, "ACCESS_TOKEN_EXPIRED");
	}

	@Test
	void lockedAccountKeepsItsOwnCode() throws Exception {
		Session session = login("mobile");
		jdbc.update("UPDATE users SET status = 'LOCKED' WHERE id = ?", userId());
		assertMe(session, 403, "SESSION_UNAVAILABLE");
	}

	// ---- Hàm phụ ----

	private record Session(String accessToken, String refreshToken) {
	}

	private Session login(String client) throws Exception {
		MockHttpServletResponse response = send(post("/api/v1/auth/login").header("X-Auth-Client", client)
			.contentType(MediaType.APPLICATION_JSON)
			.content(json.writeValueAsString(Map.of("identifier", account.user().getUsername(), "password",
					account.password(), "rememberMe", false))));
		assertThat(response.getStatus()).isEqualTo(200);
		Map<String, Object> body = parse(response);
		String refreshToken = client.equals("web") ? response.getCookie(COOKIE).getValue()
				: body.get("refreshToken").toString();
		return new Session(body.get("accessToken").toString(), refreshToken);
	}

	private static MockHttpServletRequestBuilder logout(String client) {
		return post(LOGOUT).header("X-Auth-Client", client);
	}

	private static MockHttpServletRequestBuilder mobile(String refreshToken) {
		return logout("mobile").header("Authorization", "Bearer " + refreshToken);
	}

	private static MockHttpServletRequestBuilder web(String refreshToken) {
		return logout("web").header("Origin", WEB_ORIGIN).cookie(new Cookie(COOKIE, refreshToken));
	}

	private static void assertNoContent(MockHttpServletResponse response) throws Exception {
		assertThat(response.getStatus()).isEqualTo(204);
		assertThat(response.getContentAsString()).isEmpty();
		assertThat(response.getHeader("Cache-Control")).isEqualTo("no-store");
		assertThat(response.getHeader("X-Request-Id")).isNotNull();
	}

	private static void assertDeletesCookie(MockHttpServletResponse response) {
		assertThat(response.getHeader("Set-Cookie")).startsWith(COOKIE + "=;")
			.contains("Path=/", "Secure", "HttpOnly", "SameSite=Lax", "Max-Age=0")
			.doesNotContain("Domain");
	}

	private void assertError(MockHttpServletRequestBuilder request, int status, String code) throws Exception {
		MockHttpServletResponse response = send(request);
		assertThat(response.getStatus()).isEqualTo(status);
		assertThat(response.getHeader("Set-Cookie")).isNull();
		assertThat(parse(response)).containsOnlyKeys("code", "message", "requestId").containsEntry("code", code);
	}

	private void assertMe(Session session, int status, String code) throws Exception {
		MockHttpServletResponse response = send(
				get("/api/v1/users/me").header("Authorization", "Bearer " + session.accessToken()));
		assertThat(response.getStatus()).isEqualTo(status);
		if (code != null) {
			assertThat(parse(response)).containsEntry("code", code);
		}
		if (status == 401) {
			assertThat(response.getHeader("WWW-Authenticate")).isEqualTo("Bearer");
		}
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
