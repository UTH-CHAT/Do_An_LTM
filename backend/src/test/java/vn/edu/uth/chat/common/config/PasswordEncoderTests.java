package vn.edu.uth.chat.common.config;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.password.PasswordEncoder;

/** PasswordEncoder phải là Argon2id (SEC-02, contract v0.4). Test thuần, không cần Spring hay DB. */
class PasswordEncoderTests {

	private final PasswordEncoder encoder = new SecurityConfig().passwordEncoder();

	@Test
	void usesArgon2idAndVerifiesPassword() {
		String hash = encoder.encode("MatKhau@123");
		assertThat(hash).startsWith("$argon2id$");
		assertThat(hash).doesNotContain("MatKhau@123");
		assertThat(encoder.matches("MatKhau@123", hash)).isTrue();
		assertThat(encoder.matches("sai-mat-khau", hash)).isFalse();
	}

	@Test
	void samePasswordGivesDifferentHashes() {
		assertThat(encoder.encode("abc")).isNotEqualTo(encoder.encode("abc"));
	}
}
