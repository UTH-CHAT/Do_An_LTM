package vn.edu.uth.chat.common.error;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.ResultActions;

import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;
import vn.edu.uth.chat.IntegrationTest;

/**
 * Mọi lỗi phải đúng schema ApiError của contract: đúng ba trường code, message, requestId;
 * requestId là UUID và trùng header X-Request-Id; có Cache-Control: no-store.
 */
class ApiErrorFormatTests extends IntegrationTest {

	@Autowired
	MockMvc mvc;

	@Autowired
	JsonMapper jsonMapper;

	@Test
	void apiWithoutTokenReturns401InApiErrorFormat() throws Exception {
		Map<String, Object> body = assertApiError(mvc.perform(get("/api/v1/users/me")), 401, "AUTH_TOKEN_INVALID");
		assertThat(body.get("message")).isEqualTo("Phiên truy cập không hợp lệ hoặc đã hết hạn.");
	}

	@Test
	void unauthorizedHasBearerChallenge() throws Exception {
		mvc.perform(get("/api/v1/users/me")).andExpect(header().string("WWW-Authenticate", "Bearer"));
	}

	@Test
	void eachRequestGetsANewRequestId() throws Exception {
		String first = mvc.perform(get("/api/v1/users/me")).andReturn().getResponse().getHeader("X-Request-Id");
		String second = mvc.perform(get("/api/v1/users/me")).andReturn().getResponse().getHeader("X-Request-Id");
		assertThat(first).isNotEqualTo(second);
	}

	@Test
	void clientCannotChooseRequestId() throws Exception {
		String sent = "11111111-1111-1111-1111-111111111111";
		String got = mvc.perform(get("/api/v1/users/me").header("X-Request-Id", sent))
			.andReturn()
			.getResponse()
			.getHeader("X-Request-Id");
		assertThat(got).isNotEqualTo(sent);
	}

	@Test
	@WithMockUser
	void forbiddenReturns403AccessDenied() throws Exception {
		assertApiError(mvc.perform(get("/test-probe/forbidden")), 403, "ACCESS_DENIED");
	}

	@Test
	@WithMockUser
	void unknownPathReturns404() throws Exception {
		assertApiError(mvc.perform(get("/api/v1/khong-ton-tai")), 404, "INVALID_REQUEST");
	}

	@Test
	@WithMockUser
	void malformedJsonReturns400() throws Exception {
		assertApiError(mvc.perform(post("/test-probe/json").contentType(MediaType.APPLICATION_JSON).content("{bad")),
				400, "INVALID_REQUEST");
	}

	@Test
	@WithMockUser
	void validationFailureReturns400() throws Exception {
		assertApiError(mvc.perform(post("/test-probe/json").contentType(MediaType.APPLICATION_JSON).content("{\"name\":\"\"}")),
				400, "INVALID_REQUEST");
	}

	@Test
	@WithMockUser
	void wrongContentTypeReturns415() throws Exception {
		assertApiError(mvc.perform(post("/test-probe/json").contentType(MediaType.TEXT_PLAIN).content("x")), 415,
				"UNSUPPORTED_MEDIA_TYPE");
	}

	@Test
	@WithMockUser
	void unexpectedErrorReturns500WithoutLeakingDetails() throws Exception {
		Map<String, Object> body = assertApiError(mvc.perform(get("/test-probe/boom")), 500, "INTERNAL_ERROR");
		assertThat(body.get("message").toString()).doesNotContain("secret internal detail");
	}

	private Map<String, Object> assertApiError(ResultActions actions, int status, String code) throws Exception {
		MvcResult result = actions.andExpect(status().is(status))
			.andExpect(header().string("Cache-Control", "no-store"))
			.andReturn();
		String json = result.getResponse().getContentAsString(java.nio.charset.StandardCharsets.UTF_8);
		Map<String, Object> body = jsonMapper.readValue(json, new TypeReference<Map<String, Object>>() {
		});
		assertThat(body).containsOnlyKeys("code", "message", "requestId");
		assertThat(body.get("code")).isEqualTo(code);
		assertThat(body.get("message").toString()).isNotBlank();
		String requestId = body.get("requestId").toString();
		assertThat(UUID.fromString(requestId).toString()).isEqualTo(requestId);
		assertThat(result.getResponse().getHeader("X-Request-Id")).isEqualTo(requestId);
		assertThat(result.getResponse().getContentType()).startsWith(MediaType.APPLICATION_JSON_VALUE);
		return body;
	}
}
