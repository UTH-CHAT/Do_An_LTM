package vn.edu.uth.chat.conversation;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.time.Instant;
import java.util.List;
import java.util.Map;

import com.fasterxml.jackson.annotation.JsonInclude;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import tools.jackson.databind.json.JsonMapper;
import vn.edu.uth.chat.messaging.Message;
import vn.edu.uth.chat.messaging.MessageService;
import vn.edu.uth.chat.user.CurrentUserResponse;
import vn.edu.uth.chat.user.User;
import vn.edu.uth.chat.user.UserService;

class ConversationListServiceTests {

	ConversationRepository conversations;

	ConversationMemberRepository members;

	UserService userService;

	MessageService messageService;

	ConversationListService service;

	@BeforeEach
	void setup() {
		conversations = mock(ConversationRepository.class);
		members = mock(ConversationMemberRepository.class);
		userService = mock(UserService.class);
		messageService = mock(MessageService.class);
		service = new ConversationListService(conversations, members, userService, messageService);
	}

	@Test
	void emptyMembershipReturnsEmptyListWithoutExtraQueries() {
		when(userService.getCurrentUser("4"))
			.thenReturn(new CurrentUserResponse("4", "admin01", "Quản trị viên D", List.of("ADMIN")));
		when(members.findConversationIdsByUserId(4L)).thenReturn(List.of());

		ConversationListResponse response = service.listForUser("4");

		assertThat(response.items()).isEmpty();
		verifyNoInteractions(conversations, messageService);
	}

	@Test
	void buildsMembersLastMessageAndSortsDeterministically() {
		User userA = user(1L, "0000000001", "Sinh viên A");
		User userB = user(2L, "0000000002", " ");
		User userC = user(3L, "0000000003", "Sinh viên C");
		User formerSender = user(9L, "0000000009", "Cựu thành viên");

		Conversation room101 = new Conversation(101L, "Phòng 101 (A-B)", "DIRECT", Instant.EPOCH);
		Conversation room103 = new Conversation(103L, "Nhóm 103 (A-B-C)", "GROUP", Instant.EPOCH);
		Conversation room104 = new Conversation(104L, null, "GROUP", Instant.EPOCH);

		Message msg101 = message(10L, "m-101", 101L, 9L, "Tin cũ", Instant.parse("2026-12-26T08:00:00Z"));
		Message msg103 = message(11L, "m-103", 103L, 3L, "Tin mới hơn", Instant.parse("2026-12-26T09:00:00Z"));

		when(userService.getCurrentUser("1"))
			.thenReturn(new CurrentUserResponse("1", "0000000001", "Sinh viên A", List.of("STUDENT")));
		when(members.findConversationIdsByUserId(1L)).thenReturn(List.of(101L, 103L, 104L));
		when(conversations.findAllById(List.of(101L, 103L, 104L))).thenReturn(List.of(room101, room103, room104));
		when(members.findByConversationIds(List.of(101L, 103L, 104L))).thenReturn(List.of(
				new ConversationMember(101L, 1L, Instant.EPOCH),
				new ConversationMember(101L, 2L, Instant.EPOCH),
				new ConversationMember(103L, 1L, Instant.EPOCH),
				new ConversationMember(103L, 2L, Instant.EPOCH),
				new ConversationMember(103L, 3L, Instant.EPOCH),
				new ConversationMember(104L, 1L, Instant.EPOCH)));
		when(messageService.findLatestByConversationIds(List.of(101L, 103L, 104L)))
			.thenReturn(Map.of(101L, msg101, 103L, msg103));
		when(messageService.countUnreadByConversationIds(List.of(101L, 103L, 104L), 1L))
			.thenReturn(Map.of(101L, 2L, 103L, 5L));
		when(userService.findMapByIds(any())).thenReturn(Map.of(
				1L, userA,
				2L, userB,
				3L, userC,
				9L, formerSender));

		ConversationListResponse response = service.listForUser("1");

		assertThat(response.items()).extracting(ConversationSummary::id).containsExactly("103", "101", "104");

		ConversationSummary s103 = response.items().get(0);
		assertThat(s103.lastMessage()).isEqualTo(
				new ConversationLastMessage("m-103", "3", "Sinh viên C", "Tin mới hơn", "2026-12-26T09:00:00Z"));
		assertThat(s103.unreadCount()).isEqualTo(5L);
		assertThat(s103.members()).extracting(ConversationMemberSummary::displayName)
			.containsExactly("Sinh viên A", "0000000002", "Sinh viên C");

		ConversationSummary s101 = response.items().get(1);
		assertThat(s101.lastMessage()).isEqualTo(
				new ConversationLastMessage("m-101", "9", "Cựu thành viên", "Tin cũ", "2026-12-26T08:00:00Z"));
		assertThat(s101.unreadCount()).isEqualTo(2L);

		ConversationSummary s104 = response.items().get(2);
		assertThat(s104.name()).isNull();
		assertThat(s104.lastMessage()).isNull();
		assertThat(s104.unreadCount()).isZero();
	}

	@Test
	void summaryExplicitlySerializesNullNameAndLastMessageEvenUnderNonNullDefault() {
		JsonMapper mapper = JsonMapper.builder()
			.changeDefaultPropertyInclusion(v -> v.withValueInclusion(JsonInclude.Include.NON_NULL))
			.build();
		ConversationSummary summary = new ConversationSummary("104", null, "GROUP", List.of(), null, 3L);

		String raw = mapper.writeValueAsString(summary);

		assertThat(raw).contains("\"name\":null").contains("\"lastMessage\":null").contains("\"unreadCount\":3");
	}

	@Test
	void tieBreaksByMessageIdWhenSentAtMatches() {
		User userA = user(1L, "0000000001", "Sinh viên A");
		Instant sameTime = Instant.parse("2026-12-26T09:00:00Z");

		Conversation room101 = new Conversation(101L, "Phòng 101", "DIRECT", Instant.EPOCH);
		Conversation room103 = new Conversation(103L, "Nhóm 103", "GROUP", Instant.EPOCH);
		Message msg101 = message(10L, "m-101", 101L, 1L, "Tin 101", sameTime);
		Message msg103 = message(20L, "m-103", 103L, 1L, "Tin 103", sameTime);

		when(userService.getCurrentUser("1"))
			.thenReturn(new CurrentUserResponse("1", "0000000001", "Sinh viên A", List.of("STUDENT")));
		when(members.findConversationIdsByUserId(1L)).thenReturn(List.of(101L, 103L));
		when(conversations.findAllById(List.of(101L, 103L))).thenReturn(List.of(room101, room103));
		when(members.findByConversationIds(List.of(101L, 103L))).thenReturn(List.of(
				new ConversationMember(101L, 1L, Instant.EPOCH),
				new ConversationMember(103L, 1L, Instant.EPOCH)));
		when(messageService.findLatestByConversationIds(List.of(101L, 103L)))
			.thenReturn(Map.of(101L, msg101, 103L, msg103));
		when(userService.findMapByIds(any())).thenReturn(Map.of(1L, userA));

		ConversationListResponse response = service.listForUser("1");

		assertThat(response.items()).extracting(ConversationSummary::id).containsExactly("103", "101");
	}

	private static User user(Long id, String username, String displayName) {
		User user = new User(username, "hash", displayName, "STUDENT", "ACTIVE");
		ReflectionTestUtils.setField(user, "id", id);
		return user;
	}

	private static Message message(Long id, String clientMsgId, Long conversationId, Long senderId, String content,
			Instant createdAt) {
		Message msg = new Message(clientMsgId, conversationId, senderId, content, createdAt, id);
		ReflectionTestUtils.setField(msg, "id", id);
		return msg;
	}
}
