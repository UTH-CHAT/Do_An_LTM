package vn.edu.uth.chat.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import jakarta.servlet.http.Cookie;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.logging.LogLevel;
import org.springframework.boot.logging.LoggingSystem;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;
import vn.edu.uth.chat.IntegrationTest;
import vn.edu.uth.chat.TestAccounts;
import vn.edu.uth.chat.TestAccounts.Account;
import vn.edu.uth.chat.user.UserRepository;

@ExtendWith(OutputCaptureExtension.class)
class LoginTests extends IntegrationTest {

	private static final String LOGIN = "/api/v1/auth/login";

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
	LoggingSystem logging;

	Account account;

	@BeforeEach
	void createAccount() {
		account = TestAccounts.create(users, encoder, "STUDENT", "ACTIVE");
	}

	// ---- Đăng nhập đúng ----

	@Test
	void mobileGetsRefreshTokenInJsonAndNoCookie() throws Exception {
		MockHttpServletResponse response = send(login("mobile", validBody()));

		assertThat(response.getStatus()).isEqualTo(200);
		assertThat(response.getHeader("Cache-Control")).isEqualTo("no-store");
		assertThat(response.getHeader("Set-Cookie")).isNull();
		Map<String, Object> body = parse(response);
		assertThat(body).containsOnlyKeys("accessToken", "tokenType", "expiresIn", "refreshToken", "user",
				"sessionExpiresAt", "sessionScope");
		assertThat(body.get("refreshToken").toString()).hasSize(43);
		assertCommonFields(body);
	}

	@Test
	void webGetsSessionCookieAndNoRefreshTokenInJson() throws Exception {
		MockHttpServletResponse response = send(login("web", validBody()));

		assertThat(response.getStatus()).isEqualTo(200);
		Map<String, Object> body = parse(response);
		assertThat(body).containsOnlyKeys("accessToken", "tokenType", "expiresIn", "user", "sessionExpiresAt",
				"sessionScope");
		assertCommonFields(body);
		assertThat(response.getHeader("Set-Cookie")).startsWith("__Host-uth_refresh=")
			.contains("Path=/", "Secure", "HttpOnly", "SameSite=Lax")
			.doesNotContain("Domain", "Max-Age", "Expires");
	}

	@Test
	void rememberMeGivesWebCookieSevenDays() throws Exception {
		Map<String, Object> body = validBody();
		body.put("rememberMe", true);
		assertThat(send(login("web", body)).getHeader("Set-Cookie")).contains("Max-Age=604800");
	}

	@Test
	void accessTokenLives900SecondsAndWorksOnUsersMe() throws Exception {
		String token = parse(send(login("mobile", validBody()))).get("accessToken").toString();

		Jwt jwt = jwtDecoder.decode(token);
		assertThat(jwt.getSubject()).isEqualTo(account.user().getId().toString());
		assertThat(Duration.between(jwt.getIssuedAt(), jwt.getExpiresAt())).isEqualTo(Duration.ofSeconds(900));
		assertThat(send(get("/api/v1/users/me").header("Authorization", "Bearer " + token)).getStatus())
			.isEqualTo(200);
	}

	@Test
	void loginStoresOneSessionWithOnlyTheTokenHash() throws Exception {
		Map<String, Object> request = validBody();
		request.put("rememberMe", true);
		Map<String, Object> body = parse(send(login("mobile", request)));
		String refreshToken = body.get("refreshToken").toString();

		List<Map<String, Object>> rows = jdbc.queryForList(
				"SELECT *, refresh_token_hash = SHA2(?, 256) AS hash_ok, "
						+ "TIMESTAMPDIFF(SECOND, created_at, expires_at) AS lifetime FROM auth_sessions WHERE user_id = ?",
				refreshToken, account.user().getId());
		assertThat(rows).hasSize(1);
		Map<String, Object> row = rows.getFirst();
		assertThat(row.get("id")).isEqualTo(jwtDecoder.decode(body.get("accessToken").toString()).getClaim("sid"));
		assertThat(((Number) row.get("hash_ok")).intValue()).isEqualTo(1);
		assertThat(row.get("remember_me")).isEqualTo(true);
		assertThat(row.get("revoked_at")).isNull();
		assertThat(((Number) row.get("lifetime")).longValue()).isBetween(604_795L, 604_800L);
		assertThat(row.values()).doesNotContain(refreshToken);
	}

	@Test
	void failedLoginStoresNoSession() throws Exception {
		send(login("web", with("password", "sai-mat-khau")));
		send(login("web", with("rememberMe", "true")));
		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM auth_sessions WHERE user_id = ?", Integer.class,
				account.user().getId())).isZero();
	}

	@Test
	void identifierIsTrimmed() throws Exception {
		assertThat(send(login("mobile", with("identifier", "  " + username() + " "))).getStatus()).isEqualTo(200);
	}

	@Test
	void roleComesFromDatabase() throws Exception {
		account = TestAccounts.create(users, encoder, "ADMIN", "ACTIVE");
		Map<?, ?> user = (Map<?, ?>) parse(send(login("web", validBody()))).get("user");
		assertThat(user.get("roles")).isEqualTo(List.of("ADMIN"));
	}

	// ---- 401: mọi lý do trả về giống hệt nhau ----

	@Test
	void allCredentialFailuresLookTheSame() throws Exception {
		Account locked = TestAccounts.create(users, encoder, "STUDENT", "LOCKED");
		List<Map<String, Object>> bodies = List.of(with("password", "sai-mat-khau"),
				with("password", account.password().strip()), // mật khẩu không được tự cắt khoảng trắng
				with("identifier", "00khong-ton-tai"), with("identifier", username().substring(1)), // bỏ số 0 đầu
				with("identifier", username().toUpperCase() + "X"),
				body(locked.user().getUsername(), locked.password()), body(locked.user().getUsername(), "sai"));

		for (Map<String, Object> body : bodies) {
			MockHttpServletResponse response = send(login("web", body));
			assertThat(response.getStatus()).isEqualTo(401);
			assertThat(response.getHeader("Set-Cookie")).isNull();
			assertThat(response.getHeader("WWW-Authenticate")).isNull();
			Map<String, Object> error = parse(response);
			assertThat(error).containsOnlyKeys("code", "message", "requestId")
				.containsEntry("code", "INVALID_CREDENTIALS")
				.containsEntry("message", "Thông tin đăng nhập không hợp lệ.");
		}
	}

	@Test
	void usernameIsCaseSensitive() throws Exception {
		String name = "gv" + username();
		users.save(new vn.edu.uth.chat.user.User(name, encoder.encode("mk"), "GV", "LECTURER", "ACTIVE"));
		assertThat(send(login("web", body(name, "mk"))).getStatus()).isEqualTo(200);
		assertError(login("web", body(name.toUpperCase(), "mk")), 401, "INVALID_CREDENTIALS");
	}

	// ---- 400 ----

	@ParameterizedTest
	@ValueSource(strings = { "identifier", "password", "rememberMe" })
	void missingOrNullFieldIs400(String field) throws Exception {
		assertError(login("web", with(field, null)), 400, "INVALID_REQUEST");
		Map<String, Object> body = validBody();
		body.remove(field);
		assertError(login("web", body), 400, "INVALID_REQUEST");
	}

	@Test
	void wrongTypeOrValueIs400() throws Exception {
		for (Map<String, Object> body : List.of(with("identifier", 123), with("password", 123),
				with("rememberMe", "true"), with("rememberMe", 1), with("identifier", ""), with("identifier", "   "),
				with("identifier", "a@ut.edu.vn"), with("identifier", "a".repeat(255)), with("password", ""),
				with("password", "a".repeat(257)))) {
			assertError(login("web", body), 400, "INVALID_REQUEST");
		}
	}

	@Test
	void unknownFieldIs400() throws Exception {
		assertError(login("web", with("role", "ADMIN")), 400, "INVALID_REQUEST");
	}

	@ParameterizedTest
	@ValueSource(strings = { "", "null", "[]", "\"x\"", "{bad" })
	void bodyThatIsNotAnObjectIs400(String raw) throws Exception {
		assertError(post(LOGIN).header("X-Auth-Client", "web").contentType(MediaType.APPLICATION_JSON).content(raw),
				400, "INVALID_REQUEST");
	}

	@Test
	void missingOrUnknownAuthClientIs400() throws Exception {
		assertError(post(LOGIN).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(validBody())),
				400, "INVALID_REQUEST");
		assertError(login("desktop", validBody()), 400, "INVALID_REQUEST");
	}

	@Test
	void mixedCredentialsAre400() throws Exception {
		assertError(login("web", validBody()).header("Authorization", "Bearer abc"), 400, "INVALID_REQUEST");
		Cookie cookie = new Cookie("__Host-uth_refresh", "abc");
		assertError(login("mobile", validBody()).cookie(cookie), 400, "INVALID_REQUEST");
		assertThat(send(login("web", validBody()).cookie(cookie)).getStatus()).isEqualTo(200);
	}

	// ---- Khác ----

	@Test
	void maintenanceScopeIsRefused() throws Exception {
		assertError(login("web", validBody()).header("X-Auth-Scope", "maintenance"), 403, "ACCESS_DENIED");
		assertError(login("web", validBody()).header("X-Auth-Scope", "khac"), 400, "INVALID_REQUEST");
	}

	@Test
	void wrongContentTypeIs415() throws Exception {
		assertError(post(LOGIN).header("X-Auth-Client", "web").contentType(MediaType.TEXT_PLAIN).content("x"), 415,
				"UNSUPPORTED_MEDIA_TYPE");
	}

	@Test
	void onlyPostLoginIsPublic() throws Exception {
		assertError(get(LOGIN), 401, "AUTH_TOKEN_INVALID");
		for (String path : List.of("/api/v1/auth/refresh", LOGIN + "/khac")) {
			assertError(post(path), 401, "AUTH_TOKEN_INVALID");
		}
	}

	@Test
	void passwordAndTokensAreNeverLogged(CapturedOutput output) throws Exception {
		String logger = "org.springframework.web";
		logging.setLogLevel(logger, LogLevel.DEBUG);
		try {
			Map<String, Object> body = parse(send(login("mobile", validBody())));
			String badPassword = "mat-khau-qua-dai-".repeat(20);
			send(login("mobile", with("password", badPassword)));

			// Chứng minh log DEBUG thật sự đang được ghi, nếu không các kiểm tra dưới vô nghĩa.
			assertThat(output.getAll()).contains("LoginRequest[password=***");
			assertThat(output.getAll()).doesNotContain(account.password().strip(), "mat-khau-qua-dai-",
					body.get("accessToken").toString(), body.get("refreshToken").toString());
		}
		finally {
			logging.setLogLevel(logger, null);
		}
	}

	// ---- Hàm phụ ----

	private void assertCommonFields(Map<String, Object> body) {
		assertThat(body).containsEntry("tokenType", "Bearer")
			.containsEntry("expiresIn", 900)
			.containsEntry("sessionScope", "standard")
			.containsEntry("user", Map.of("id", account.user().getId().toString(), "identifier", username(),
					"displayName", "Người dùng thử", "roles", List.of("STUDENT")));
		String expiresAt = body.get("sessionExpiresAt").toString();
		assertThat(expiresAt).endsWith("Z");
		assertThat(Duration.between(Instant.now(), Instant.parse(expiresAt))).isBetween(Duration.ofDays(7).minusMinutes(1),
				Duration.ofDays(7));
	}

	private void assertError(MockHttpServletRequestBuilder request, int status, String code) throws Exception {
		MockHttpServletResponse response = send(request);
		assertThat(response.getStatus()).isEqualTo(status);
		assertThat(response.getHeader("Set-Cookie")).isNull();
		assertThat(parse(response)).containsOnlyKeys("code", "message", "requestId").containsEntry("code", code);
	}

	private String username() {
		return account.user().getUsername();
	}

	private Map<String, Object> validBody() {
		return body(username(), account.password());
	}

	private Map<String, Object> with(String field, Object value) {
		Map<String, Object> body = validBody();
		body.put(field, value);
		return body;
	}

	private static Map<String, Object> body(String identifier, String password) {
		return new HashMap<>(Map.of("identifier", identifier, "password", password, "rememberMe", false));
	}

	private MockHttpServletRequestBuilder login(String client, Map<String, Object> body) {
		return post(LOGIN).header("X-Auth-Client", client)
			.contentType(MediaType.APPLICATION_JSON)
			.content(rawJson(body));
	}

	/** Tự ghép để giữ được trường null (mapper của ứng dụng bỏ qua null). */
	private String rawJson(Map<String, Object> body) {
		return body.entrySet()
			.stream()
			.map(entry -> json.writeValueAsString(entry.getKey()) + ":" + json.writeValueAsString(entry.getValue()))
			.collect(java.util.stream.Collectors.joining(",", "{", "}"));
	}

	private MockHttpServletResponse send(MockHttpServletRequestBuilder request) throws Exception {
		return mvc.perform(request).andReturn().getResponse();
	}

	private Map<String, Object> parse(MockHttpServletResponse response) throws Exception {
		return json.readValue(response.getContentAsString(StandardCharsets.UTF_8), new TypeReference<>() {
		});
	}
}
