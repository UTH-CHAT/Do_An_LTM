package vn.edu.uth.chat.friend;

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import com.fasterxml.jackson.annotation.JsonInclude;

import vn.edu.uth.chat.messaging.RealtimeEnvelope;
import vn.edu.uth.chat.user.User;

/** DTO trả về/nhận vào cho các endpoint {@code /api/v1/friends/**} (khớp docs/contracts/openapi.yaml). */
public final class FriendDtos {

	private FriendDtos() {
	}

	public record FriendUserSummary(String id, String identifier, String displayName) {

		public static FriendUserSummary from(User user) {
			return new FriendUserSummary(user.getId().toString(), user.getUsername(), user.getDisplayName());
		}

		public Map<String, Object> toMap() {
			Map<String, Object> map = new LinkedHashMap<>();
			map.put("id", id);
			map.put("identifier", identifier);
			map.put("displayName", displayName);
			return map;
		}
	}

	public record FriendItem(String userId, String identifier, String displayName, String friendsSince) {

		public static FriendItem of(User user, Instant friendsSince) {
			return new FriendItem(user.getId().toString(), user.getUsername(), user.getDisplayName(),
					RealtimeEnvelope.formatUtc(friendsSince));
		}
	}

	public record FriendListResponse(List<FriendItem> items) {
	}

	public record FriendRequestItem(String id, FriendUserSummary sender, FriendUserSummary receiver,
			FriendRequestStatus status, String createdAt, String updatedAt) {

		public static FriendRequestItem of(FriendRequest request, User sender, User receiver) {
			return new FriendRequestItem(request.getId().toString(), FriendUserSummary.from(sender),
					FriendUserSummary.from(receiver), request.getStatus(),
					RealtimeEnvelope.formatUtc(request.getCreatedAt()),
					RealtimeEnvelope.formatUtc(request.getUpdatedAt()));
		}
	}

	public record FriendRequestListResponse(List<FriendRequestItem> items) {
	}

	public enum FriendshipRelationshipStatus {
		NONE,
		PENDING_OUTGOING,
		PENDING_INCOMING,
		FRIENDS
	}

	@JsonInclude(JsonInclude.Include.ALWAYS)
	public record FriendshipStatusResponse(String userId, FriendshipRelationshipStatus status, String requestId) {
	}
}
