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

	/** Trả map {@code conversationId -> số tin chưa đọc} cho {@code userId} (phòng không có tin chưa đọc không có key). */
	@Transactional(readOnly = true)
	public Map<Long, Long> countUnreadByConversationIds(Collection<Long> conversationIds, Long userId) {
		if (conversationIds == null || conversationIds.isEmpty() || userId == null) {
			return Map.of();
		}
		Map<Long, Long> counts = new HashMap<>();
		for (Object[] row : messages.countUnreadByConversationIds(conversationIds, userId)) {
			counts.put((Long) row[0], (Long) row[1]);
		}
		return counts;
	}
}
