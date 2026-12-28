package vn.edu.uth.chat.conversation;

import java.time.Instant;
import java.util.List;
import java.util.OptionalLong;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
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

	/**
	 * Cấp seq kế tiếp cho một tin nhắn mới. Phải gọi trong đúng transaction ghi tin đó: dòng hội thoại bị khóa tới
	 * khi commit, nên hai tin gửi cùng lúc không trùng seq và tin seq lớn không hiện ra trước tin seq nhỏ.
	 * Transaction rollback thì seq cũng được trả lại.
	 *
	 * @return rỗng nếu hội thoại không còn tồn tại
	 */
	@Transactional(propagation = Propagation.MANDATORY)
	public OptionalLong allocateNextSeq(Long conversationId) {
		if (conversations.incrementLastSeq(conversationId) == 0) {
			return OptionalLong.empty();
		}
		return OptionalLong.of(conversations.findLastSeq(conversationId));
	}

	/**
	 * Tiến mốc đã đọc ({@code last_read_seq}) của thành viên trong transaction hiện hành.
	 * Chỉ cập nhật khi {@code lastReadSeq} lớn hơn giá trị đang lưu để bản tin cũ/trùng không làm lùi trạng thái.
	 *
	 * @return {@code true} nếu mốc đã đọc thực sự tiến lên
	 */
	@Transactional(propagation = Propagation.MANDATORY)
	public boolean advanceLastReadSeq(Long conversationId, Long userId, Long lastReadSeq, Instant lastReadAt) {
		if (conversationId == null || userId == null || lastReadSeq == null || lastReadSeq <= 0) {
			return false;
		}
		return members.advanceLastReadSeq(conversationId, userId, lastReadSeq, lastReadAt) > 0;
	}
}
