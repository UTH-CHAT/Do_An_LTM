package vn.edu.uth.chat.user;

import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** API người dùng. Spring Security đã kiểm access token trước khi request vào tới đây. */
@RestController
@RequestMapping("/api/v1/users")
public class UserController {

	private final UserService userService;

	public UserController(UserService userService) {
		this.userService = userService;
	}

	@GetMapping("/me")
	ResponseEntity<CurrentUserResponse> me(Authentication authentication) {
		// Với JWT, getName() là claim "sub", tức id người dùng.
		return ResponseEntity.ok()
			.cacheControl(CacheControl.noStore())
			.body(userService.getCurrentUser(authentication.getName()));
	}
}
