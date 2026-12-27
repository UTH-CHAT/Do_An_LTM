package vn.edu.uth.chat.messaging;

import java.util.List;

import org.springframework.data.domain.Limit;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import vn.edu.uth.chat.common.error.ApiErrors;
import vn.edu.uth.chat.common.error.ApiException;
import vn.edu.uth.chat.common.error.ErrorCode;
import vn.edu.uth.chat.conversation.ConversationService;
import vn.edu.uth.chat.messaging.MessageCursor.Direction;
import vn.edu.uth.chat.user.UserService;

/** Đọc lịch sử tin nhắn của một hội thoại theo trang, từ mới về cũ. */
@Service
class MessageHistoryService {

	private final MessageRepository messages;

	private final ConversationService conversations;

	private final UserService users;

	private final MessageCursorCodec cursors;

	MessageHistoryService(MessageRepository messages, ConversationService conversations, UserService users,
			MessageCursorCodec cursors) {
		this.messages = messages;
		this.conversations = conversations;
		this.users = users;
		this.cursors = cursors;
	}

	/**
	 * Một trang lịch sử. Kiểm quyền trước khi xem cursor, nên người ngoài phòng luôn nhận 403.
	 *
	 * @param beforeCursor {@code null} để lấy trang mới nhất
	 */
	@Transactional(readOnly = true)
	public ConversationMessagePage readPage(Long userId, Long conversationId, int limit, String beforeCursor) {
		requireReadable(userId, conversationId);

		boolean firstPage = beforeCursor == null;
		MessageCursor cursor = firstPage ? null
				: cursors.decode(beforeCursor, Direction.HISTORY, userId, conversationId)
					.orElseThrow(() -> new ApiException(HttpStatus.BAD_REQUEST, ErrorCode.INVALID_REQUEST,
							ApiErrors.messageFor(400)));
		long before = firstPage ? Long.MAX_VALUE : cursor.position();

		// Lấy dư một tin để biết còn trang cũ hơn hay không.
		List<Message> newestFirst = messages.findByConversationIdAndSeqLessThanOrderBySeqDesc(conversationId, before,
				Limit.of(limit + 1));
		boolean hasOlder = newestFirst.size() > limit;
		List<Message> page = hasOlder ? newestFirst.subList(0, limit) : newestFirst;

		long snapshotSeq = firstPage ? (page.isEmpty() ? 0 : page.getFirst().getSeq()) : cursor.snapshotSeq();
		String nextCursor = hasOlder ? cursors.encode(new MessageCursor(Direction.HISTORY, userId, conversationId,
				page.getLast().getSeq(), snapshotSeq)) : null;
		// Contract: chỉ trang đầu trả resumeCursor, là mốc bắt đầu cho /messages/sync.
		String resumeCursor = firstPage ? cursors.encode(
				new MessageCursor(Direction.SYNC, userId, conversationId, snapshotSeq, snapshotSeq)) : null;

		return new ConversationMessagePage(page.reversed().stream().map(ConversationMessage::from).toList(),
				nextCursor, resumeCursor);
	}

	/** Contract chỉ cho mã {@code ACCESS_DENIED} ở API này, kể cả khi tài khoản bị khóa hoặc phòng không tồn tại. */
	private void requireReadable(Long userId, Long conversationId) {
		if (!users.isActive(userId) || !conversations.isMember(conversationId, userId)) {
			throw new ApiException(HttpStatus.FORBIDDEN, ErrorCode.ACCESS_DENIED, ApiErrors.messageFor(403));
		}
	}
}
