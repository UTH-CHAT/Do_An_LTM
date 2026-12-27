package vn.edu.uth.chat.messaging;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.messaging.Message;
import org.springframework.messaging.simp.SimpMessageHeaderAccessor;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.messaging.support.MessageHeaderAccessor;

import tools.jackson.databind.json.JsonMapper;
import vn.edu.uth.chat.conversation.ConversationService;
import vn.edu.uth.chat.user.CurrentUserResponse;
import vn.edu.uth.chat.user.UserService;

class RealtimePublisherTests {

	private final SimpMessagingTemplate messagingTemplate = mock(SimpMessagingTemplate.class);

	private final UserService users = mock(UserService.class);

	private final ConversationService conversations = mock(ConversationService.class);

	private final WebSocketSessionRegistry sessions = mock(WebSocketSessionRegistry.class);

	private final RealtimePublisher publisher = new RealtimePublisher(messagingTemplate, JsonMapper.builder().build(),
			users, conversations, sessions);

	@Test
	void fanoutSkipsExcludedSessionAndContinuesWhenAnotherSessionFails() {
		when(sessions.activeSessionIds(1L)).thenReturn(List.of("sA1", "sA2", "sA3"));
		when(sessions.activeSessionIds(2L)).thenReturn(List.of("sB1"));
		when(users.getCurrentUser("1")).thenReturn(new CurrentUserResponse("1", "001", "A", List.of("STUDENT")));
		when(users.getCurrentUser("2")).thenReturn(new CurrentUserResponse("2", "002", "B", List.of("STUDENT")));
		when(conversations.isMember(101L, 1L)).thenReturn(true);
		when(conversations.isMember(101L, 2L)).thenReturn(true);

		List<String> deliveredSessionIds = new ArrayList<>();
		doAnswer(invocation -> {
			Message<?> message = invocation.getArgument(1);
			SimpMessageHeaderAccessor accessor = MessageHeaderAccessor.getAccessor(message,
					SimpMessageHeaderAccessor.class);
			String sessionId = accessor != null ? accessor.getSessionId() : null;
			if ("sA2".equals(sessionId)) {
				throw new IllegalStateException("broken tab socket");
			}
			deliveredSessionIds.add(sessionId);
			return null;
		}).when(messagingTemplate).send(any(String.class), any(Message.class));

		RealtimeEnvelope event = RealtimeEnvelope.messageEvent(UUID.randomUUID().toString(),
				UUID.randomUUID().toString(), 101L, "Xin chào", 1L, Instant.parse("2026-12-27T05:00:00Z"));

		publisher.fanoutMessage(List.of(1L, 2L), event, 101L, "sA1");

		assertThat(deliveredSessionIds).containsExactly("sA3", "sB1");
	}
}
