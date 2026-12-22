package vn.edu.uth.chat.common.config;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.List;

import org.junit.jupiter.api.Test;

/** JWT_SECRET thiếu hoặc ngắn thì không khởi động, và thông báo lỗi không được chứa giá trị khóa. */
class AppSecurityPropertiesTests {

	@Test
	void missingSecretFails() {
		assertThatThrownBy(() -> new AppSecurityProperties(null, List.of(), false).afterPropertiesSet())
			.isInstanceOf(IllegalStateException.class)
			.hasMessageContaining("Thiếu JWT_SECRET");
	}

	@Test
	void shortSecretFailsWithoutLeakingIt() {
		String secret = "khoa-ngan-bi-mat";
		assertThatThrownBy(() -> new AppSecurityProperties(secret, List.of(), false).afterPropertiesSet())
			.isInstanceOf(IllegalStateException.class)
			.hasMessageContaining("quá ngắn")
			.hasMessageNotContaining(secret);
	}

	@Test
	void secretIsHiddenInToString() {
		String secret = "x".repeat(40);
		AppSecurityProperties props = new AppSecurityProperties(secret, List.of(), false);
		assertThatCode(props::afterPropertiesSet).doesNotThrowAnyException();
		org.assertj.core.api.Assertions.assertThat(props.toString()).doesNotContain(secret);
	}
}
