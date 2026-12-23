package vn.edu.uth.chat.user;

import java.util.List;

/** Hồ sơ trả cho client, đúng schema {@code CurrentUser} trong contract. Dùng ở cả login và /users/me. */
public record CurrentUserResponse(String id, String identifier, String displayName, List<String> roles) {

	public static CurrentUserResponse from(User user) {
		String name = user.getDisplayName();
		return new CurrentUserResponse(user.getId().toString(), user.getUsername(),
				name == null || name.isBlank() ? user.getUsername() : name, List.of(user.getRole()));
	}
}
