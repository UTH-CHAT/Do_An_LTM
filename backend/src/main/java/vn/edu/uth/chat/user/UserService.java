package vn.edu.uth.chat.user;

import java.util.Collection;
import java.util.HashMap;
import java.util.Map;
import java.util.Optional;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

import vn.edu.uth.chat.common.error.ApiErrors;
import vn.edu.uth.chat.common.error.ApiException;
import vn.edu.uth.chat.common.error.ErrorCode;

/** Nghiệp vụ tra cứu người dùng. Module khác đi qua lớp này, không gọi thẳng {@link UserRepository}. */
@Service
public class UserService {

	private final UserRepository users;

	public UserService(UserRepository users) {
		this.users = users;
	}

	/**
	 * Tìm đúng nguyên văn username. Collation của MySQL coi "ADMIN01" và "admin01" là một,
	 * nên phải so lại bằng Java.
	 */
	public Optional<User> findByUsername(String username) {
		return users.findByUsername(username).filter(user -> user.getUsername().equals(username));
	}

	/**
	 * Hồ sơ của chủ access token. Luôn đọc DB để biết vai trò và trạng thái mới nhất.
	 *
	 * @param subject claim {@code sub} của JWT, là id người dùng
	 */
	public CurrentUserResponse getCurrentUser(String subject) {
		User user = parseId(subject).flatMap(users::findById)
			.orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, ErrorCode.AUTH_TOKEN_INVALID,
					ApiErrors.messageFor(401)));
		if (!user.isActive()) {
			throw new ApiException(HttpStatus.FORBIDDEN, ErrorCode.SESSION_UNAVAILABLE,
					"Phiên không thể tiếp tục. Vui lòng đăng nhập lại.");
		}
		return CurrentUserResponse.from(user);
	}

	/** Tài khoản có tồn tại và đang được phép dùng hệ thống không. Luôn đọc DB. */
	public boolean isActive(Long userId) {
		return users.findById(userId).filter(User::isActive).isPresent();
	}

	/** Tra cứu hàng loạt người dùng theo danh sách id (dùng để ghép thành viên và tên người gửi). */
	public Map<Long, User> findMapByIds(Collection<Long> ids) {
		if (ids == null || ids.isEmpty()) {
			return Map.of();
		}
		Map<Long, User> result = new HashMap<>();
		for (User user : users.findAllById(ids)) {
			result.put(user.getId(), user);
		}
		return result;
	}

	private static Optional<Long> parseId(String subject) {
		try {
			return Optional.of(Long.valueOf(subject));
		}
		catch (NumberFormatException ex) {
			return Optional.empty();
		}
	}
}
