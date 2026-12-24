package vn.edu.uth.chat.user;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import javax.crypto.spec.SecretKeySpec;

import com.nimbusds.jose.jwk.source.ImmutableSecret;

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
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;
import vn.edu.uth.chat.IntegrationTest;
import vn.edu.uth.chat.TestAccounts;
import vn.edu.uth.chat.TestSessions;

class CurrentUserTests extends IntegrationTest {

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

	User user;

	/** Phiên thật của user, để token tự ký qua được bước kiểm phiên. */
	String sid;

	@BeforeEach
	void createAccount() {
		user = TestAccounts.create(users, passwordEncoder, "STUDENT", "ACTIVE").user();
		sid = TestSessions.create(jdbc, user.getId());
	}

	@Test
	void validTokenReturnsProfile() throws Exception {
		MockHttpServletResponse response = me(validToken());
		assertThat(response.getStatus()).isEqualTo(200);
		assertThat(response.getHeader("Cache-Control")).isEqualTo("no-store");
		assertThat(parse(response)).isEqualTo(Map.of("id", user.getId().toString(), "identifier", user.getUsername(),
				"displayName", "Người dùng thử", "roles", List.of("STUDENT")));
	}

	@Test
	void missingTokenIsInvalid() throws Exception {
		assertUnauthorized(send(get("/api/v1/users/me")), "AUTH_TOKEN_INVALID");
	}

	@Test
	void malformedOrTamperedTokenIsInvalid() throws Exception {
		String[] parts = validToken().split("\\.");
		String otherPayload = token(jwtEncoder, "999999999", Instant.now().plusSeconds(60)).split("\\.")[1];
		for (String bad : List.of("abc", "a.b.c", "co khoang trang", parts[0] + "." + parts[1] + ".",
				parts[0] + "." + otherPayload + "." + parts[2])) {
			assertUnauthorized(me(bad), "AUTH_TOKEN_INVALID");
		}
	}

	@Test
	void tokenSignedWithAnotherKeyIsInvalidEvenWhenExpired() throws Exception {
		byte[] key = "mot-khoa-khac-hoan-toan-dai-hon-32-ky-tu".getBytes(StandardCharsets.UTF_8);
		JwtEncoder other = new NimbusJwtEncoder(new ImmutableSecret<>(new SecretKeySpec(key, "HmacSHA256")));
		String id = user.getId().toString();
		assertUnauthorized(me(token(other, id, Instant.now().plusSeconds(60))), "AUTH_TOKEN_INVALID");
		assertUnauthorized(me(token(other, id, Instant.now().minusSeconds(60))), "AUTH_TOKEN_INVALID");
	}

	@Test
	void expiredTokenHasItsOwnCode() throws Exception {
		// Chỉ quá hạn 2 giây: không được có thời gian dung sai.
		String token = token(jwtEncoder, user.getId().toString(), Instant.now().minusSeconds(2));
		assertUnauthorized(me(token), "ACCESS_TOKEN_EXPIRED");
	}

	@Test
	void tokenWithoutExpiryOrWithBadSubjectIsInvalid() throws Exception {
		assertUnauthorized(me(token(jwtEncoder, user.getId().toString(), null)), "AUTH_TOKEN_INVALID");
		assertUnauthorized(me(token(jwtEncoder, "khong-phai-so", Instant.now().plusSeconds(60))), "AUTH_TOKEN_INVALID");
	}

	@Test
	void tokenWithoutSessionOrWithUnknownSessionIsInvalid() throws Exception {
		String id = user.getId().toString();
		Instant expiresAt = Instant.now().plusSeconds(60);
		assertUnauthorized(me(token(jwtEncoder, id, expiresAt, null)), "AUTH_TOKEN_INVALID");
		assertUnauthorized(me(token(jwtEncoder, id, expiresAt, UUID.randomUUID().toString())), "AUTH_TOKEN_INVALID");
	}

	@Test
	void expiredTokenOfRevokedSessionIsStillReportedAsExpired() throws Exception {
		jdbc.update("UPDATE auth_sessions SET revoked_at = CURRENT_TIMESTAMP WHERE id = ?", sid);
		String id = user.getId().toString();
		assertUnauthorized(me(token(jwtEncoder, id, Instant.now().minusSeconds(2))), "ACCESS_TOKEN_EXPIRED");
		assertUnauthorized(me(token(jwtEncoder, id, Instant.now().plusSeconds(60))), "SESSION_REVOKED");
	}

	@Test
	void deletedAccountIsInvalid() throws Exception {
		String token = validToken();
		users.delete(user);
		assertUnauthorized(me(token), "AUTH_TOKEN_INVALID");
	}

	@Test
	void accountLockedAfterLoginIs403() throws Exception {
		String token = validToken();
		jdbc.update("UPDATE users SET status = 'LOCKED' WHERE id = ?", user.getId());
		MockHttpServletResponse response = me(token);
		assertThat(response.getStatus()).isEqualTo(403);
		assertThat(parse(response)).containsEntry("code", "SESSION_UNAVAILABLE");
	}

	private String validToken() {
		return token(jwtEncoder, user.getId().toString(), Instant.now().plusSeconds(60));
	}

	private String token(JwtEncoder encoder, String subject, Instant expiresAt) {
		return token(encoder, subject, expiresAt, sid);
	}

	private static String token(JwtEncoder encoder, String subject, Instant expiresAt, String sid) {
		JwtClaimsSet.Builder claims = JwtClaimsSet.builder().subject(subject);
		if (sid != null) {
			claims.claim("sid", sid);
		}
		if (expiresAt != null) {
			claims.issuedAt(expiresAt.minusSeconds(900)).expiresAt(expiresAt);
		}
		return encoder.encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), claims.build()))
			.getTokenValue();
	}

	private void assertUnauthorized(MockHttpServletResponse response, String code) throws Exception {
		assertThat(response.getStatus()).isEqualTo(401);
		assertThat(response.getHeader("WWW-Authenticate")).isEqualTo("Bearer");
		assertThat(parse(response)).containsOnlyKeys("code", "message", "requestId").containsEntry("code", code);
	}

	private MockHttpServletResponse me(String token) throws Exception {
		return send(get("/api/v1/users/me").header("Authorization", "Bearer " + token));
	}

	private MockHttpServletResponse send(MockHttpServletRequestBuilder request) throws Exception {
		return mvc.perform(request).andReturn().getResponse();
	}

	private Map<String, Object> parse(MockHttpServletResponse response) throws Exception {
		return json.readValue(response.getContentAsString(StandardCharsets.UTF_8), new TypeReference<>() {
		});
	}
}
