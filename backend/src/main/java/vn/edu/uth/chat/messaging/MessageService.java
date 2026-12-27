package vn.edu.uth.chat.messaging;

import java.util.Collection;
import java.util.HashMap;
import java.util.Map;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Nghiệp vụ đọc tin nhắn cho các module khác. Cố ý không phụ thuộc {@code ConversationService}
 * để tránh vòng phụ thuộc bean.
 */
@Service
public class MessageService {

	private final MessageRepository messages;

	public MessageService(MessageRepository messages) {
		this.messages = messages;
	}

	/** Trả map {@code conversationId -> tin nhắn cuối cùng} cho các hội thoại yêu cầu. */
	@Transactional(readOnly = true)
	public Map<Long, Message> findLatestByConversationIds(Collection<Long> conversationIds) {
		if (conversationIds == null || conversationIds.isEmpty()) {
			return Map.of();
		}
		Map<Long, Message> latest = new HashMap<>();
		for (Message message : messages.findLatestByConversationIds(conversationIds)) {
			latest.put(message.getConversationId(), message);
		}
		return latest;
	}
}
