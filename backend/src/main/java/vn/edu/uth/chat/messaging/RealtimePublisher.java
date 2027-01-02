package vn.edu.uth.chat.messaging;

import java.nio.charset.StandardCharsets;
import java.util.List;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.messaging.simp.SimpMessageHeaderAccessor;
import org.springframework.messaging.simp.SimpMessageType;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.messaging.support.MessageBuilder;
import org.springframework.stereotype.Component;
import org.springframework.util.MimeType;

import tools.jackson.databind.json.JsonMapper;
import vn.edu.uth.chat.common.error.ApiException;
import vn.edu.uth.chat.conversation.ConversationService;
import vn.edu.uth.chat.user.UserService;

/**
 * Phát các envelope UTF-8 JSON tới queue riêng {@code /user/queue/realtime}.
 * Gửi thẳng {@code Message<byte[]>} để không phụ thuộc {@code ByteArrayMessageConverter}
 * (mặc định chỉ nhận {@code application/octet-stream}).
 */
@Component
public class RealtimePublisher {

	static final String USER_QUEUE = "/queue/realtime";

	private static final MimeType APPLICATION_JSON_UTF8 = new MimeType("application", "json", StandardCharsets.UTF_8);

	private static final Logger log = LoggerFactory.getLogger(RealtimePublisher.class);

	private final SimpMessagingTemplate messagingTemplate;

	private final JsonMapper json;

	private final UserService users;

	private final ConversationService conversations;

	private final WebSocketSessionRegistry sessions;

	RealtimePublisher(SimpMessagingTemplate messagingTemplate, JsonMapper json, UserService users,
			ConversationService conversations, WebSocketSessionRegistry sessions) {
		this.messagingTemplate = messagingTemplate;
		this.json = json;
		this.users = users;
		this.conversations = conversations;
		this.sessions = sessions;
	}

	void sendToSession(String userId, String sessionId, RealtimeEnvelope envelope) {
		byte[] bytes = json.writeValueAsBytes(envelope);
		String destination = userDestination(userId);
		SimpMessageHeaderAccessor accessor = SimpMessageHeaderAccessor.create(SimpMessageType.MESSAGE);
		accessor.setSessionId(sessionId);
		accessor.setDestination(destination);
		accessor.setContentType(APPLICATION_JSON_UTF8);
		accessor.setLeaveMutable(true);
		messagingTemplate.send(destination, MessageBuilder.createMessage(bytes, accessor.getMessageHeaders()));
	}

	void sendErrorToSession(String userId, String sessionId, String requestId, RealtimeErrorCode code,
			String message) {
		sendToSession(userId, sessionId, RealtimeEnvelope.error(requestId, code, message));
	}

	void fanoutMessage(List<Long> recipientIds, RealtimeEnvelope event, Long conversationId,
			String excludedSessionId) {
		byte[] bytes;
		try {
			bytes = json.writeValueAsBytes(event);
		}
		catch (RuntimeException ex) {
			log.error("Failed to serialize realtime messageId={} conversationId={}", event.messageId(), conversationId,
					ex);
			return;
		}
		for (Long recipientId : recipientIds) {
			List<String> activeSessions;
			try {
				activeSessions = getAllowedActiveSessions(recipientId, conversationId);
			}
			catch (RuntimeException ex) {
				// Commit DB đã xong; lỗi phát cho một người nhận không được làm mất ACK hoặc ảnh hưởng người khác.
				log.warn("Failed to resolve active sessions for messageId={} userId={}: {}", event.messageId(),
						recipientId, ex.getClass().getSimpleName());
				continue;
			}
			if (activeSessions.isEmpty()) {
				continue;
			}
			String destination = userDestination(recipientId.toString());
			for (String sessionId : activeSessions) {
				if (sessionId.equals(excludedSessionId)) {
					continue;
				}
				try {
					SimpMessageHeaderAccessor accessor = SimpMessageHeaderAccessor.create(SimpMessageType.MESSAGE);
					accessor.setSessionId(sessionId);
					accessor.setDestination(destination);
					accessor.setContentType(APPLICATION_JSON_UTF8);
					accessor.setLeaveMutable(true);
					messagingTemplate.send(destination,
							MessageBuilder.createMessage(bytes, accessor.getMessageHeaders()));
				}
				catch (RuntimeException ex) {
					// Lỗi trên một tab/thiết bị không được chặn các tab/thiết bị khác nhận tin.
					log.warn("Failed to fanout messageId={} to userId={} sessionId={}: {}", event.messageId(),
							recipientId, sessionId, ex.getClass().getSimpleName());
				}
			}
		}
	}

	public void fanoutToUser(Long recipientId, RealtimeEnvelope event) {
		byte[] bytes;
		try {
			bytes = json.writeValueAsBytes(event);
		}
		catch (RuntimeException ex) {
			log.error("Failed to serialize realtime type={} requestId={}", event.type(), event.requestId(), ex);
			return;
		}
		List<String> activeSessions;
		try {
			activeSessions = sessions.activeSessionIds(recipientId);
			if (activeSessions.isEmpty()) {
				return;
			}
			users.getCurrentUser(recipientId.toString());
		}
		catch (RuntimeException ex) {
			log.warn("Failed to resolve active sessions for type={} userId={}: {}", event.type(), recipientId,
					ex.getClass().getSimpleName());
			return;
		}
		String destination = userDestination(recipientId.toString());
		for (String sessionId : activeSessions) {
			try {
				SimpMessageHeaderAccessor accessor = SimpMessageHeaderAccessor.create(SimpMessageType.MESSAGE);
				accessor.setSessionId(sessionId);
				accessor.setDestination(destination);
				accessor.setContentType(APPLICATION_JSON_UTF8);
				accessor.setLeaveMutable(true);
				messagingTemplate.send(destination, MessageBuilder.createMessage(bytes, accessor.getMessageHeaders()));
			}
			catch (RuntimeException ex) {
				log.warn("Failed to fanout type={} to userId={} sessionId={}: {}", event.type(), recipientId,
						sessionId, ex.getClass().getSimpleName());
			}
		}
	}

	private List<String> getAllowedActiveSessions(Long recipientId, Long conversationId) {
		try {
			List<String> activeSessions = sessions.activeSessionIds(recipientId);
			if (activeSessions.isEmpty()) {
				return List.of();
			}
			users.getCurrentUser(recipientId.toString());
			return conversations.isMember(conversationId, recipientId) ? activeSessions : List.of();
		}
		catch (ApiException ex) {
			return List.of();
		}
	}

	private static String userDestination(String userId) {
		return "/user/" + userId + USER_QUEUE;
	}
}
