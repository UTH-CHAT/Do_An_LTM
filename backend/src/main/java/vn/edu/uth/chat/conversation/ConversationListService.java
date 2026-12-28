package vn.edu.uth.chat.conversation;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import vn.edu.uth.chat.messaging.Message;
import vn.edu.uth.chat.messaging.MessageService;
import vn.edu.uth.chat.messaging.RealtimeEnvelope;
import vn.edu.uth.chat.user.CurrentUserResponse;
import vn.edu.uth.chat.user.User;
import vn.edu.uth.chat.user.UserService;

/**
 * Ghép danh sách phòng chat của người dùng hiện tại: thông tin phòng, thành viên và tin nhắn cuối.
 * Tách khỏi {@link ConversationService} để tránh vòng phụ thuộc với module {@code messaging}.
 */
@Service
public class ConversationListService {

	private final ConversationRepository conversations;

	private final ConversationMemberRepository members;

	private final UserService userService;

	private final MessageService messageService;

	public ConversationListService(ConversationRepository conversations, ConversationMemberRepository members,
			UserService userService, MessageService messageService) {
		this.conversations = conversations;
		this.members = members;
		this.userService = userService;
		this.messageService = messageService;
	}

	/**
	 * Danh sách phòng chat mà chủ access token đang là thành viên.
	 * Luôn kiểm tra tài khoản tồn tại và đang hoạt động qua {@link UserService#getCurrentUser(String)}.
	 *
	 * @param subject claim {@code sub} của JWT, là id người dùng
	 */
	@Transactional(readOnly = true)
	public ConversationListResponse listForUser(String subject) {
		CurrentUserResponse currentUser = userService.getCurrentUser(subject);
		Long userId = Long.valueOf(currentUser.id());

		List<Long> conversationIds = members.findConversationIdsByUserId(userId);
		if (conversationIds.isEmpty()) {
			return new ConversationListResponse(List.of());
		}

		List<Conversation> rooms = new ArrayList<>(conversations.findAllById(conversationIds));
		if (rooms.isEmpty()) {
			return new ConversationListResponse(List.of());
		}

		Map<Long, List<ConversationMember>> membersByRoom = new HashMap<>();
		Set<Long> userIds = new HashSet<>();
		for (ConversationMember member : members.findByConversationIds(conversationIds)) {
			membersByRoom.computeIfAbsent(member.getConversationId(), ignored -> new ArrayList<>()).add(member);
			userIds.add(member.getUserId());
		}

		Map<Long, Message> lastMessages = messageService.findLatestByConversationIds(conversationIds);
		for (Message last : lastMessages.values()) {
			userIds.add(last.getSenderId());
		}

		Map<Long, Long> unreadCounts = messageService.countUnreadByConversationIds(conversationIds, userId);

		Map<Long, User> usersById = userService.findMapByIds(userIds);

		rooms.sort((c1, c2) -> compareByLatestActivity(c1, c2, lastMessages));

		List<ConversationSummary> items = rooms.stream()
			.map(room -> toSummary(room, membersByRoom.getOrDefault(room.getId(), List.of()),
					lastMessages.get(room.getId()), usersById, unreadCounts.getOrDefault(room.getId(), 0L)))
			.toList();
		return new ConversationListResponse(items);
	}

	@Transactional(readOnly = true)
	public ConversationSummary getSummaryForUser(Long conversationId, Long userId) {
		Conversation room = conversations.findById(conversationId)
			.orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Conversation not found"));

		List<Long> singleId = List.of(conversationId);
		List<ConversationMember> roomMembers = members.findByConversationIds(singleId);

		boolean isMember = roomMembers.stream().anyMatch(member -> userId.equals(member.getUserId()));
		if (!isMember) {
			throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Not a member of this conversation");
		}

		Set<Long> userIds = new HashSet<>();
		for (ConversationMember member : roomMembers) {
			userIds.add(member.getUserId());
		}

		Map<Long, Message> lastMessages = messageService.findLatestByConversationIds(singleId);
		Message lastMessage = lastMessages.get(conversationId);
		if (lastMessage != null) {
			userIds.add(lastMessage.getSenderId());
		}

		Map<Long, Long> unreadCounts = messageService.countUnreadByConversationIds(singleId, userId);
		Map<Long, User> usersById = userService.findMapByIds(userIds);

		return toSummary(room, roomMembers, lastMessage, usersById, unreadCounts.getOrDefault(conversationId, 0L));
	}

	private static ConversationSummary toSummary(Conversation room, List<ConversationMember> roomMembers,
			Message lastMessage, Map<Long, User> usersById, long unreadCount) {
		List<ConversationMemberSummary> memberSummaries = roomMembers.stream()
			.map(member -> {
				User user = usersById.get(member.getUserId());
				return user != null ? ConversationMemberSummary.from(user, member.getLastReadSeq()) : null;
			})
			.filter(summary -> summary != null)
			.toList();

		ConversationLastMessage lastSummary = null;
		if (lastMessage != null) {
			User sender = usersById.get(lastMessage.getSenderId());
			String senderDisplayName = sender != null ? ConversationMemberSummary.resolveDisplayName(sender)
					: lastMessage.getSenderId().toString();
			String sentAt = lastMessage.getCreatedAt() != null ? RealtimeEnvelope.formatUtc(lastMessage.getCreatedAt())
					: null;
			lastSummary = new ConversationLastMessage(lastMessage.getClientMsgId(),
					lastMessage.getSenderId().toString(), senderDisplayName, lastMessage.getContent(), sentAt);
		}

		return new ConversationSummary(room.getId().toString(), room.getName(), room.getType(), memberSummaries,
				lastSummary, unreadCount);
	}

	private static int compareByLatestActivity(Conversation c1, Conversation c2, Map<Long, Message> lastMessages) {
		Message m1 = lastMessages.get(c1.getId());
		Message m2 = lastMessages.get(c2.getId());
		if (m1 != null && m2 == null) {
			return -1;
		}
		if (m1 == null && m2 != null) {
			return 1;
		}
		if (m1 != null) {
			int byTime = compareInstantsDescNullsLast(m1.getCreatedAt(), m2.getCreatedAt());
			if (byTime != 0) {
				return byTime;
			}
			int byId = Comparator.comparing(Message::getId, Comparator.nullsLast(Comparator.reverseOrder()))
				.compare(m1, m2);
			if (byId != 0) {
				return byId;
			}
		}
		return Long.compare(c1.getId(), c2.getId());
	}

	private static int compareInstantsDescNullsLast(Instant a, Instant b) {
		if (a == null && b == null) {
			return 0;
		}
		if (a == null) {
			return 1;
		}
		if (b == null) {
			return -1;
		}
		return b.compareTo(a);
	}
}