package vn.edu.uth.chat;

import java.util.UUID;

import org.springframework.security.crypto.password.PasswordEncoder;

import vn.edu.uth.chat.user.User;
import vn.edu.uth.chat.user.UserRepository;

/** Tạo tài khoản riêng cho từng test, username và mật khẩu ngẫu nhiên. Không dùng dữ liệu mẫu V2. */
public final class TestAccounts {

	/** Tài khoản vừa tạo cùng mật khẩu rõ (chỉ có trong test). */
	public record Account(User user, String password) {
	}

	private TestAccounts() {
	}

	public static Account create(UserRepository users, PasswordEncoder encoder, String role, String status) {
		// Bắt đầu bằng "00" để luôn kiểm việc giữ số 0 đầu; khoảng trắng trong mật khẩu phải được giữ nguyên.
		String username = "00" + UUID.randomUUID().toString().replace("-", "");
		String password = " Mk " + UUID.randomUUID() + " ";
		User user = users.save(new User(username, encoder.encode(password), "Người dùng thử", role, status));
		return new Account(user, password);
	}
}
