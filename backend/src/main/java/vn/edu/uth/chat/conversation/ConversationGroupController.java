package vn.edu.uth.chat.conversation;

import java.net.URI;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import jakarta.validation.Valid;
import vn.edu.uth.chat.conversation.ConversationDtos.AddMembersRequest;
import vn.edu.uth.chat.conversation.ConversationDtos.CreateDirectRequest;
import vn.edu.uth.chat.conversation.ConversationDtos.CreateGroupRequest;
import vn.edu.uth.chat.conversation.ConversationGroupService.DirectResult;

@RestController
@RequestMapping("/api/v1/conversations")
public class ConversationGroupController {

	private final ConversationGroupService service;

	public ConversationGroupController(ConversationGroupService service) {
		this.service = service;
	}

	private long parseCurrentUserId(Authentication authentication) {
		if (authentication == null || !authentication.isAuthenticated()) {
			throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Unauthorized");
		}
		Object principal = authentication.getPrincipal();
		if (principal instanceof Long id) {
			return id;
		}
		if (principal instanceof Jwt jwt) {
			Object uid = jwt.getClaims().get("uid");
			String raw = uid != null ? String.valueOf(uid) : jwt.getSubject();
			try {
				return Long.parseLong(raw.trim());
			} catch (Exception ex) {
				throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid user principal");
			}
		}
		try {
			return Long.parseLong(authentication.getName().trim());
		} catch (Exception ex) {
			throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid user principal");
		}
	}

	@PostMapping("/direct")
	public ResponseEntity<ConversationSummary> createOrGetDirect(
		@Valid @RequestBody CreateDirectRequest request,
		Authentication authentication
	) {
		long currentUserId = parseCurrentUserId(authentication);
		DirectResult result = service.createOrGetDirect(currentUserId, request);
		if (result.created()) {
			return ResponseEntity.created(URI.create("/api/v1/conversations/" + result.conversation().id()))
				.body(result.conversation());
		}
		return ResponseEntity.ok(result.conversation());
	}

	@PostMapping("/group")
	public ResponseEntity<ConversationSummary> createGroup(
		@Valid @RequestBody CreateGroupRequest request,
		Authentication authentication
	) {
		long currentUserId = parseCurrentUserId(authentication);
		ConversationSummary created = service.createGroup(currentUserId, request);
		return ResponseEntity.created(URI.create("/api/v1/conversations/" + created.id()))
			.body(created);
	}

	@PostMapping("/{id}/members")
	public ResponseEntity<ConversationSummary> addMembers(
		@PathVariable String id,
		@Valid @RequestBody AddMembersRequest request,
		Authentication authentication
	) {
		long currentUserId = parseCurrentUserId(authentication);
		return ResponseEntity.ok(service.addMembers(currentUserId, id, request));
	}

	@PostMapping("/{id}/leave")
	public ResponseEntity<Void> leaveGroup(
		@PathVariable String id,
		Authentication authentication
	) {
		long currentUserId = parseCurrentUserId(authentication);
		service.leaveGroup(currentUserId, id);
		return ResponseEntity.noContent().build();
	}
}