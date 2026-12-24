package vn.edu.uth.chat.conversation;

import java.util.List;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Nghiệp vụ tra cứu hội thoại và quyền thành viên. Module khác đi qua lớp này,
 * không gọi thẳng repository.
 */
@Service
public class ConversationService {

	private final ConversationRepository conversations;

	private final ConversationMemberRepository members;

	public ConversationService(ConversationRepository conversations, ConversationMemberRepository members) {
		this.conversations = conversations;
		this.members = members;
	}

	/** Kiểm tra hội thoại tồn tại và {@code userId} hiện đang là thành viên. */
	@Transactional(readOnly = true)
	public boolean isMember(Long conversationId, Long userId) {
		return conversationId != null && userId != null && conversations.existsById(conversationId)
				&& members.existsByConversationIdAndUserId(conversationId, userId);
	}

	/** Danh sách {@code userId} của các thành viên hiện hành trong hội thoại. */
	@Transactional(readOnly = true)
	public List<Long> getMemberIds(Long conversationId) {
		if (conversationId == null) {
			return List.of();
		}
		return members.findUserIdsByConversationId(conversationId);
	}
}
