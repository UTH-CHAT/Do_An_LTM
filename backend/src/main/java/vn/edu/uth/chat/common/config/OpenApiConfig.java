package vn.edu.uth.chat.common.config;

import io.swagger.v3.oas.models.Components;
import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.info.Info;
import io.swagger.v3.oas.models.security.SecurityRequirement;
import io.swagger.v3.oas.models.security.SecurityScheme;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * Thông tin hiển thị trên Swagger UI (chỉ bật ở profile dev).
 * Nút "Authorize" dùng Bearer JWT, đúng cách gọi API trong contract.
 * Contract gốc vẫn là docs/contracts/openapi.yaml; trang này chỉ phản ánh code đã viết.
 */
@Configuration
public class OpenApiConfig {

	private static final String BEARER = "bearerAuth";

	@Bean
	OpenAPI uthChatOpenApi() {
		return new OpenAPI()
			.info(new Info().title("UTH CHAT API")
				.version("v1")
				.description("Backend UTH CHAT. Contract chính thức: docs/contracts/openapi.yaml (v0.4)."))
			.components(new Components().addSecuritySchemes(BEARER,
					new SecurityScheme().type(SecurityScheme.Type.HTTP).scheme("bearer").bearerFormat("JWT")))
			.addSecurityItem(new SecurityRequirement().addList(BEARER));
	}
}
