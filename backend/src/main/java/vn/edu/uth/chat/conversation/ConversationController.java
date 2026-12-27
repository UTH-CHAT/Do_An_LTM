package vn.edu.uth.chat.conversation;

import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** API phòng chat. Spring Security đã kiểm access token trước khi request vào tới đây. */
@RestController
@RequestMapping("/api/v1/conversations")
public class ConversationController {

	private final ConversationListService conversationListService;

	public ConversationController(ConversationListService conversationListService) {
		this.conversationListService = conversationListService;
	}

	@GetMapping
	ResponseEntity<ConversationListResponse> list(Authentication authentication) {
		return ResponseEntity.ok()
			.cacheControl(CacheControl.noStore())
			.body(conversationListService.listForUser(authentication.getName()));
	}
}
