package vn.edu.uth.chat.friend;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import vn.edu.uth.chat.common.error.ApiException;
import vn.edu.uth.chat.common.error.ErrorCode;
import vn.edu.uth.chat.friend.FriendDtos.FriendItem;
import vn.edu.uth.chat.friend.FriendDtos.FriendListResponse;
import vn.edu.uth.chat.friend.FriendDtos.FriendRequestItem;
import vn.edu.uth.chat.friend.FriendDtos.FriendRequestListResponse;
import vn.edu.uth.chat.friend.FriendDtos.FriendUserSummary;
import vn.edu.uth.chat.friend.FriendDtos.FriendshipRelationshipStatus;
import vn.edu.uth.chat.friend.FriendDtos.FriendshipStatusResponse;
import vn.edu.uth.chat.messaging.RealtimeEnvelope;
import vn.edu.uth.chat.messaging.RealtimePublisher;
import vn.edu.uth.chat.user.User;
import vn.edu.uth.chat.user.UserService;

/**
 * Nghiệp vụ kết bạn (W4-BE-02), bám sát {@code docs/contracts/openapi.yaml} và {@code realtime-protocol.md}.
 *
 * <p>Mọi thao tác ghi dùng {@link TransactionTemplate} để đảm bảo sự kiện {@code FRIENDSHIP_UPDATE}
 * chỉ được phát <b>sau khi</b> giao dịch DB đã commit thành công.
 */
@Service
public class FriendService {

	private static final Pattern POSITIVE_DECIMAL_ID = Pattern.compile("^[1-9][0-9]{0,18}$");

	private static final String ACTION_REQUEST_RECEIVED = "REQUEST_RECEIVED";

	private static final String ACTION_REQUEST_ACCEPTED = "REQUEST_ACCEPTED";

	private static final String ACTION_REQUEST_REJECTED = "REQUEST_REJECTED";

	private static final String ACTION_REQUEST_CANCELLED = "REQUEST_CANCELLED";

	private static final String ACTION_FRIEND_REMOVED = "FRIEND_REMOVED";

	private final FriendRequestRepository friendRequests;

	private final FriendshipRepository friendships;

	private final UserService users;

	private final RealtimePublisher realtimePublisher;

	private final TransactionTemplate transactionTemplate;

	public FriendService(FriendRequestRepository friendRequests, FriendshipRepository friendships, UserService users,
			RealtimePublisher realtimePublisher, TransactionTemplate transactionTemplate) {
		this.friendRequests = friendRequests;
		this.friendships = friendships;
		this.users = users;
		this.realtimePublisher = realtimePublisher;
		this.transactionTemplate = transactionTemplate;
	}

	public FriendListResponse listFriends(String currentUserSubject, String q) {
		Long currentUserId = requireActiveUserId(currentUserSubject);
		String normalizedQuery = normalizeQuery(q);

		List<Friendship> rows = friendships.findAllForUser(currentUserId);
		if (rows.isEmpty()) {
			return new FriendListResponse(List.of());
		}

		Set<Long> friendIds = new HashSet<>(rows.size());
		for (Friendship row : rows) {
			friendIds.add(row.otherUserId(currentUserId));
		}
		Map<Long, User> userMap = users.findMapByIds(friendIds);

		List<FriendItem> items = new ArrayList<>();
		for (Friendship row : rows) {
			User friend = userMap.get(row.otherUserId(currentUserId));
			if (friend == null) {
				continue;
			}
			if (normalizedQuery != null && !matchesQuery(friend, normalizedQuery)) {
				continue;
			}
			items.add(FriendItem.of(friend, row.getCreatedAt()));
		}
		items.sort(Comparator.comparing(FriendItem::displayName, String.CASE_INSENSITIVE_ORDER)
			.thenComparing(FriendItem::identifier));
		return new FriendListResponse(items);
	}

	public FriendRequestListResponse listFriendRequests(String currentUserSubject, String direction, String status) {
		Long currentUserId = requireActiveUserId(currentUserSubject);
		String normalizedDirection = direction == null ? "incoming" : direction;
		FriendRequestStatus parsedStatus = parseStatus(status == null ? "PENDING" : status);

		List<FriendRequest> rows = switch (normalizedDirection) {
			case "incoming" -> friendRequests.findByReceiverIdAndStatusOrderByCreatedAtDescIdDesc(currentUserId,
					parsedStatus);
			case "outgoing" -> friendRequests.findBySenderIdAndStatusOrderByCreatedAtDescIdDesc(currentUserId,
					parsedStatus);
			case "all" -> friendRequests.findAllForUserByStatus(currentUserId, parsedStatus);
			default -> throw invalidRequest("Tham số direction không hợp lệ.");
		};

		if (rows.isEmpty()) {
			return new FriendRequestListResponse(List.of());
		}

		Set<Long> userIds = new HashSet<>();
		for (FriendRequest row : rows) {
			userIds.add(row.getSenderId());
			userIds.add(row.getReceiverId());
		}
		Map<Long, User> userMap = users.findMapByIds(userIds);

		List<FriendRequestItem> items = new ArrayList<>(rows.size());
		for (FriendRequest row : rows) {
			User sender = userMap.get(row.getSenderId());
			User receiver = userMap.get(row.getReceiverId());
			if (sender == null || receiver == null) {
				continue;
			}
			items.add(FriendRequestItem.of(row, sender, receiver));
		}
		return new FriendRequestListResponse(items);
	}

	public FriendshipStatusResponse getFriendshipStatus(String currentUserSubject, String targetUserIdRaw) {
		Long currentUserId = requireActiveUserId(currentUserSubject);
		Long targetUserId = parsePositiveId(targetUserIdRaw, "targetUserId");
		requireActiveTargetUser(targetUserId);

		if (currentUserId.equals(targetUserId)) {
			return new FriendshipStatusResponse(targetUserId.toString(), FriendshipRelationshipStatus.NONE, null);
		}
		if (friendships.existsById(new FriendshipId(currentUserId, targetUserId))) {
			return new FriendshipStatusResponse(targetUserId.toString(), FriendshipRelationshipStatus.FRIENDS, null);
		}
		Optional<FriendRequest> pending = friendRequests.findByPairAndStatus(currentUserId, targetUserId,
				FriendRequestStatus.PENDING);
		if (pending.isPresent()) {
			FriendRequest req = pending.get();
			FriendshipRelationshipStatus status = req.getSenderId().equals(currentUserId)
					? FriendshipRelationshipStatus.PENDING_OUTGOING
					: FriendshipRelationshipStatus.PENDING_INCOMING;
			return new FriendshipStatusResponse(targetUserId.toString(), status, req.getId().toString());
		}
		return new FriendshipStatusResponse(targetUserId.toString(), FriendshipRelationshipStatus.NONE, null);
	}

	public FriendRequestItem sendFriendRequest(String currentUserSubject, String targetUserIdRaw) {
		Long senderId = requireActiveUserId(currentUserSubject);
		Long receiverId = parsePositiveId(targetUserIdRaw, "targetUserId");
		if (senderId.equals(receiverId)) {
			throw invalidRequest("Không thể gửi lời mời kết bạn cho chính mình.");
		}

		WriteOutcome<FriendRequestItem> outcome;
		try {
			outcome = transactionTemplate.execute(tx -> {
				User sender = requireActiveUser(senderId);
				User receiver = requireActiveTargetUser(receiverId);

				if (friendships.existsById(new FriendshipId(senderId, receiverId))) {
					throw new ApiException(HttpStatus.CONFLICT, ErrorCode.ALREADY_FRIENDS,
							"Hai người dùng đã là bạn bè.");
				}
				if (friendRequests.findByPairAndStatus(senderId, receiverId, FriendRequestStatus.PENDING).isPresent()) {
					throw duplicatePendingRequest();
				}

				Instant now = Instant.now();
				FriendRequest saved = friendRequests
					.saveAndFlush(new FriendRequest(senderId, receiverId, FriendRequestStatus.PENDING, now));
				FriendRequestItem dto = FriendRequestItem.of(saved, sender, receiver);
				return new WriteOutcome<>(dto, saved.getId().toString(), senderId, sender, receiver, now);
			});
		}
		catch (DataIntegrityViolationException ex) {
			// Hai request song song cùng tạo lời mời PENDING: unique index uq_friend_requests_active_pair chặn dòng thứ 2.
			throw duplicatePendingRequest();
		}

		publishFriendshipEvent(ACTION_REQUEST_RECEIVED, outcome);
		return outcome.result();
	}

	public FriendRequestItem acceptFriendRequest(String currentUserSubject, String requestIdRaw) {
		Long actorId = requireActiveUserId(currentUserSubject);
		Long requestId = parsePositiveId(requestIdRaw, "requestId");

		WriteOutcome<FriendRequestItem> outcome = transactionTemplate.execute(tx -> {
			FriendRequest request = friendRequests.findByIdForUpdate(requestId)
				.orElseThrow(() -> friendRequestNotFound());
			if (!request.getReceiverId().equals(actorId)) {
				throw new ApiException(HttpStatus.FORBIDDEN, ErrorCode.ACCESS_DENIED,
						"Bạn không có quyền chấp nhận lời mời này.");
			}
			if (request.getStatus() != FriendRequestStatus.PENDING) {
				throw friendRequestNotPending();
			}

			Instant now = Instant.now();
			request.transitionTo(FriendRequestStatus.ACCEPTED, now);
			friendRequests.save(request);

			FriendshipId pairId = new FriendshipId(request.getSenderId(), request.getReceiverId());
			if (!friendships.existsById(pairId)) {
				friendships.save(new Friendship(request.getSenderId(), request.getReceiverId(), now));
			}

			Map<Long, User> userMap = users.findMapByIds(List.of(request.getSenderId(), request.getReceiverId()));
			User sender = userMap.get(request.getSenderId());
			User receiver = userMap.get(request.getReceiverId());
			if (sender == null || receiver == null) {
				throw userNotFound();
			}
			FriendRequestItem dto = FriendRequestItem.of(request, sender, receiver);
			return new WriteOutcome<>(dto, request.getId().toString(), actorId, sender, receiver, now);
		});

		publishFriendshipEvent(ACTION_REQUEST_ACCEPTED, outcome);
		return outcome.result();
	}

	public FriendRequestItem rejectFriendRequest(String currentUserSubject, String requestIdRaw) {
		Long actorId = requireActiveUserId(currentUserSubject);
		Long requestId = parsePositiveId(requestIdRaw, "requestId");

		WriteOutcome<FriendRequestItem> outcome = transactionTemplate.execute(tx -> {
			FriendRequest request = friendRequests.findByIdForUpdate(requestId)
				.orElseThrow(() -> friendRequestNotFound());
			if (!request.getReceiverId().equals(actorId)) {
				throw new ApiException(HttpStatus.FORBIDDEN, ErrorCode.ACCESS_DENIED,
						"Bạn không có quyền từ chối lời mời này.");
			}
			if (request.getStatus() != FriendRequestStatus.PENDING) {
				throw friendRequestNotPending();
			}

			Instant now = Instant.now();
			request.transitionTo(FriendRequestStatus.REJECTED, now);
			friendRequests.save(request);

			Map<Long, User> userMap = users.findMapByIds(List.of(request.getSenderId(), request.getReceiverId()));
			User sender = userMap.get(request.getSenderId());
			User receiver = userMap.get(request.getReceiverId());
			if (sender == null || receiver == null) {
				throw userNotFound();
			}
			FriendRequestItem dto = FriendRequestItem.of(request, sender, receiver);
			return new WriteOutcome<>(dto, request.getId().toString(), actorId, sender, receiver, now);
		});

		publishFriendshipEvent(ACTION_REQUEST_REJECTED, outcome);
		return outcome.result();
	}

	public void cancelFriendRequest(String currentUserSubject, String requestIdRaw) {
		Long actorId = requireActiveUserId(currentUserSubject);
		Long requestId = parsePositiveId(requestIdRaw, "requestId");

		WriteOutcome<Void> outcome = transactionTemplate.execute(tx -> {
			FriendRequest request = friendRequests.findByIdForUpdate(requestId)
				.orElseThrow(() -> friendRequestNotFound());
			if (!request.getSenderId().equals(actorId)) {
				throw new ApiException(HttpStatus.FORBIDDEN, ErrorCode.ACCESS_DENIED,
						"Bạn không có quyền hủy lời mời này.");
			}
			if (request.getStatus() != FriendRequestStatus.PENDING) {
				throw friendRequestNotPending();
			}

			Instant now = Instant.now();
			request.transitionTo(FriendRequestStatus.CANCELLED, now);
			friendRequests.save(request);

			Map<Long, User> userMap = users.findMapByIds(List.of(request.getSenderId(), request.getReceiverId()));
			User sender = userMap.get(request.getSenderId());
			User receiver = userMap.get(request.getReceiverId());
			if (sender == null || receiver == null) {
				throw userNotFound();
			}
			return new WriteOutcome<>(null, request.getId().toString(), actorId, sender, receiver, now);
		});

		publishFriendshipEvent(ACTION_REQUEST_CANCELLED, outcome);
	}

	public void removeFriend(String currentUserSubject, String friendUserIdRaw) {
		Long actorId = requireActiveUserId(currentUserSubject);
		Long friendUserId = parsePositiveId(friendUserIdRaw, "friendUserId");

		WriteOutcome<Void> outcome = transactionTemplate.execute(tx -> {
			if (actorId.equals(friendUserId)) {
				throw friendshipNotFound();
			}
			FriendshipId pairId = new FriendshipId(actorId, friendUserId);
			Friendship friendship = friendships.findById(pairId).orElseThrow(FriendService::friendshipNotFound);
			friendships.delete(friendship);

			Map<Long, User> userMap = users.findMapByIds(List.of(actorId, friendUserId));
			User actor = userMap.get(actorId);
			User other = userMap.get(friendUserId);
			if (actor == null || other == null) {
				throw friendshipNotFound();
			}
			return new WriteOutcome<>(null, null, actorId, actor, other, Instant.now());
		});

		publishFriendshipEvent(ACTION_FRIEND_REMOVED, outcome);
	}

	private void publishFriendshipEvent(String action, WriteOutcome<?> outcome) {
		if (outcome == null) {
			return;
		}
		String eventRequestId = UUID.randomUUID().toString();
		FriendUserSummary firstSummary = FriendUserSummary.from(outcome.firstUser());
		FriendUserSummary secondSummary = FriendUserSummary.from(outcome.secondUser());

		// Mỗi bên nhận payload.user là thông tin của NGƯỜI CÒN LẠI trong mối quan hệ.
		RealtimeEnvelope toSecond = RealtimeEnvelope.friendshipUpdate(eventRequestId, action,
				outcome.friendRequestId(), outcome.actorId(), firstSummary.toMap(), outcome.occurredAt());
		RealtimeEnvelope toFirst = RealtimeEnvelope.friendshipUpdate(eventRequestId, action,
				outcome.friendRequestId(), outcome.actorId(), secondSummary.toMap(), outcome.occurredAt());

		realtimePublisher.fanoutToUser(outcome.secondUser().getId(), toSecond);
		realtimePublisher.fanoutToUser(outcome.firstUser().getId(), toFirst);
	}

	private Long requireActiveUserId(String subject) {
		return Long.valueOf(users.getCurrentUser(subject).id());
	}

	private User requireActiveUser(Long userId) {
		User user = users.findMapByIds(List.of(userId)).get(userId);
		if (user == null) {
			throw userNotFound();
		}
		return user;
	}

	private User requireActiveTargetUser(Long userId) {
		User user = users.findMapByIds(List.of(userId)).get(userId);
		if (user == null || !user.isActive()) {
			throw userNotFound();
		}
		return user;
	}

	private static Long parsePositiveId(String raw, String fieldName) {
		if (raw == null || !POSITIVE_DECIMAL_ID.matcher(raw).matches()) {
			throw invalidRequest("Trường " + fieldName + " không hợp lệ.");
		}
		try {
			return Long.valueOf(raw);
		}
		catch (NumberFormatException ex) {
			throw invalidRequest("Trường " + fieldName + " không hợp lệ.");
		}
	}

	private static String normalizeQuery(String q) {
		if (q == null) {
			return null;
		}
		if (q.isEmpty() || q.length() > 100) {
			throw invalidRequest("Tham số q phải dài từ 1 đến 100 ký tự.");
		}
		String trimmed = q.trim();
		if (trimmed.isEmpty()) {
			throw invalidRequest("Tham số q không được chỉ chứa khoảng trắng.");
		}
		return trimmed.toLowerCase(Locale.ROOT);
	}

	private static boolean matchesQuery(User user, String normalizedQuery) {
		return user.getUsername().toLowerCase(Locale.ROOT).contains(normalizedQuery)
				|| user.getDisplayName().toLowerCase(Locale.ROOT).contains(normalizedQuery);
	}

	private static FriendRequestStatus parseStatus(String raw) {
		try {
			return FriendRequestStatus.valueOf(raw);
		}
		catch (IllegalArgumentException ex) {
			throw invalidRequest("Tham số status không hợp lệ.");
		}
	}

	private static ApiException invalidRequest(String message) {
		return new ApiException(HttpStatus.BAD_REQUEST, ErrorCode.INVALID_REQUEST, message);
	}

	private static ApiException userNotFound() {
		return new ApiException(HttpStatus.NOT_FOUND, ErrorCode.USER_NOT_FOUND, "Không tìm thấy người dùng.");
	}

	private static ApiException friendRequestNotFound() {
		return new ApiException(HttpStatus.NOT_FOUND, ErrorCode.FRIEND_REQUEST_NOT_FOUND,
				"Không tìm thấy lời mời kết bạn.");
	}

	private static ApiException friendshipNotFound() {
		return new ApiException(HttpStatus.NOT_FOUND, ErrorCode.FRIENDSHIP_NOT_FOUND,
				"Hai người dùng hiện không phải bạn bè.");
	}

	private static ApiException duplicatePendingRequest() {
		return new ApiException(HttpStatus.CONFLICT, ErrorCode.FRIEND_REQUEST_ALREADY_EXISTS,
				"Đã tồn tại lời mời kết bạn đang chờ giữa hai người dùng.");
	}

	private static ApiException friendRequestNotPending() {
		return new ApiException(HttpStatus.CONFLICT, ErrorCode.FRIEND_REQUEST_NOT_PENDING,
				"Lời mời kết bạn không còn ở trạng thái PENDING.");
	}

	private record WriteOutcome<T>(T result, String friendRequestId, Long actorId, User firstUser, User secondUser,
			Instant occurredAt) {
	}
}
