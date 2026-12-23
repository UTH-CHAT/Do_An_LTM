package vn.edu.uth.chat;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.web.servlet.MockMvc;

class ApplicationSmokeTests extends IntegrationTest {

	@Autowired
	MockMvc mvc;

	@Test
	void contextLoads() {
		// Khởi động được: kết nối MySQL, chạy Flyway, Hibernate validate, Security đều ổn.
	}

	@Test
	void healthIsPublicAndUp() throws Exception {
		mvc.perform(get("/actuator/health"))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.status").value("UP"))
			.andExpect(header().exists("X-Request-Id"));
	}

	@Test
	void swaggerIsNotPublicOutsideDevProfile() throws Exception {
		mvc.perform(get("/v3/api-docs")).andExpect(status().isUnauthorized());
		mvc.perform(get("/swagger-ui/index.html")).andExpect(status().isUnauthorized());
	}
}
