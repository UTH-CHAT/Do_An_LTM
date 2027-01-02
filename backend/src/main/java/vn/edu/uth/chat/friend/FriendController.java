package vn.edu.uth.chat.friend;

import java.util.Map;

import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import vn.edu.uth.chat.common.error.ApiException;
import vn.edu.uth.chat.common.error.ErrorCode;
import vn.edu.uth.chat.friend.FriendDtos.FriendListResponse;
import vn.edu.uth.chat.friend.FriendDtos.FriendRequestItem;
import vn.edu.uth.chat.friend.FriendDtos.FriendRequestListResponse;
import vn.edu.uth.chat.friend.FriendDtos.FriendshipStatusResponse;

/** API kết bạn (W4-BE-02), bám sát {@code docs/contracts/openapi.yaml}. */
@RestController
@RequestMapping("/api/v1/friends")
public class FriendController {

	private final FriendService friendService;

	public FriendController(FriendService friendService) {
		this.friendService = friendService;
	}

	@GetMapping
	ResponseEntity<FriendListResponse> listFriends(Authentication authentication,
			@RequestParam(name = "q", required = false) String q) {
		return ResponseEntity.ok()
			.cacheControl(CacheControl.noStore())
			.body(friendService.listFriends(authentication.getName(), q));
	}

	@DeleteMapping("/{friendUserId}")
	ResponseEntity<Void> removeFriend(Authentication authentication,
			@PathVariable("friendUserId") String friendUserId) {
		friendService.removeFriend(authentication.getName(), friendUserId);
		return ResponseEntity.noContent()
			.cacheControl(CacheControl.noStore())
			.build();
	}

	@GetMapping("/status/{targetUserId}")
	ResponseEntity<FriendshipStatusResponse> getFriendshipStatus(Authentication authentication,
			@PathVariable("targetUserId") String targetUserId) {
		return ResponseEntity.ok()
			.cacheControl(CacheControl.noStore())
			.body(friendService.getFriendshipStatus(authentication.getName(), targetUserId));
	}

	@GetMapping("/requests")
	ResponseEntity<FriendRequestListResponse> listFriendRequests(Authentication authentication,
			@RequestParam(name = "direction", required = false) String direction,
			@RequestParam(name = "status", required = false) String status) {
		return ResponseEntity.ok()
			.cacheControl(CacheControl.noStore())
			.body(friendService.listFriendRequests(authentication.getName(), direction, status));
	}

	@PostMapping(path = "/requests", consumes = MediaType.APPLICATION_JSON_VALUE)
	ResponseEntity<FriendRequestItem> sendFriendRequest(Authentication authentication,
			@RequestBody Map<String, Object> body) {
		String targetUserId = extractTargetUserId(body);
		return ResponseEntity.status(HttpStatus.CREATED)
			.cacheControl(CacheControl.noStore())
			.body(friendService.sendFriendRequest(authentication.getName(), targetUserId));
	}

	@PostMapping("/requests/{requestId}/accept")
	ResponseEntity<FriendRequestItem> acceptFriendRequest(Authentication authentication,
			@PathVariable("requestId") String requestId) {
		return ResponseEntity.ok()
			.cacheControl(CacheControl.noStore())
			.body(friendService.acceptFriendRequest(authentication.getName(), requestId));
	}

	@PostMapping("/requests/{requestId}/reject")
	ResponseEntity<FriendRequestItem> rejectFriendRequest(Authentication authentication,
			@PathVariable("requestId") String requestId) {
		return ResponseEntity.ok()
			.cacheControl(CacheControl.noStore())
			.body(friendService.rejectFriendRequest(authentication.getName(), requestId));
	}

	@DeleteMapping("/requests/{requestId}")
	ResponseEntity<Void> cancelFriendRequest(Authentication authentication,
			@PathVariable("requestId") String requestId) {
		friendService.cancelFriendRequest(authentication.getName(), requestId);
		return ResponseEntity.noContent()
			.cacheControl(CacheControl.noStore())
			.build();
	}

	/** Kiểm chặt schema CreateFriendRequestBody: chỉ cho phép duy nhất trường targetUserId dạng chuỗi. */
	private static String extractTargetUserId(Map<String, Object> body) {
		if (body == null || body.size() != 1 || !body.containsKey("targetUserId")) {
			throw new ApiException(HttpStatus.BAD_REQUEST, ErrorCode.INVALID_REQUEST,
					"Yêu cầu phải chỉ chứa trường targetUserId dạng chuỗi.");
		}
		Object value = body.get("targetUserId");
		if (!(value instanceof String targetUserId)) {
			throw new ApiException(HttpStatus.BAD_REQUEST, ErrorCode.INVALID_REQUEST,
					"Trường targetUserId phải là chuỗi thập phân.");
		}
		return targetUserId;
	}
}
