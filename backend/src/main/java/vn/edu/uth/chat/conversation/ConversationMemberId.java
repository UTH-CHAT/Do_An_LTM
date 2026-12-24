package vn.edu.uth.chat.conversation;

import java.io.Serializable;
import java.util.Objects;

/** Khóa chính phức hợp của bảng {@code conversation_members}. */
public class ConversationMemberId implements Serializable {

	private static final long serialVersionUID = 1L;

	private Long conversationId;

	private Long userId;

	public ConversationMemberId() {
		// JPA cần constructor rỗng.
	}

	public ConversationMemberId(Long conversationId, Long userId) {
		this.conversationId = conversationId;
		this.userId = userId;
	}

	public Long getConversationId() {
		return conversationId;
	}

	public Long getUserId() {
		return userId;
	}

	@Override
	public boolean equals(Object o) {
		if (this == o) {
			return true;
		}
		if (!(o instanceof ConversationMemberId other)) {
			return false;
		}
		return Objects.equals(conversationId, other.conversationId) && Objects.equals(userId, other.userId);
	}

	@Override
	public int hashCode() {
		return Objects.hash(conversationId, userId);
	}
}
