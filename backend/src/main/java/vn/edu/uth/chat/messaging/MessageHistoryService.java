package vn.edu.uth.chat.messaging;

import java.util.List;
import java.util.Optional;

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

/** Đọc lịch sử và đồng bộ tin nhắn tăng dần của một hội thoại. */
@Service
class MessageHistoryService {

	private static final int MAX_CURSOR_LENGTH = 2048;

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

	/** Đồng bộ tin nhắn mới hơn {@code afterCursor} theo chiều tăng dần của {@code seq}. */
	@Transactional(readOnly = true)
	public ConversationMessagePage syncPage(Long userId, Long conversationId, int limit, String afterCursor) {
		requireReadable(userId, conversationId);

		if (afterCursor == null || afterCursor.isBlank() || afterCursor.length() > MAX_CURSOR_LENGTH) {
			throw new ApiException(HttpStatus.BAD_REQUEST, ErrorCode.INVALID_REQUEST, ApiErrors.messageFor(400));
		}

		MessageCursor cursor = decodeSyncCursor(afterCursor, userId, conversationId);

		long latestSeq = messages.findLatestSeq(conversationId).orElse(0L);
		if (cursor.snapshotSeq() > 0 && latestSeq < cursor.snapshotSeq()) {
			throw cursorResetRequired();
		}

		// Lấy dư một tin để biết còn trang tiếp theo hay không.
		List<Message> fetched = messages.findByConversationIdAndSeqGreaterThanOrderBySeqAsc(
				conversationId, cursor.position(), Limit.of(limit + 1));
		boolean hasMore = fetched.size() > limit;
		List<Message> pageMessages = hasMore ? fetched.subList(0, limit) : fetched;

		List<ConversationMessage> items = pageMessages.stream()
				.map(ConversationMessage::from)
				.toList();

		long snapshotSeq = cursor.snapshotSeq() > 0 ? cursor.snapshotSeq() : latestSeq;

		String nextCursor = null;
		if (hasMore && !pageMessages.isEmpty()) {
			Message lastOfPage = pageMessages.get(pageMessages.size() - 1);
			nextCursor = cursors.encode(new MessageCursor(
					Direction.SYNC, userId, conversationId, lastOfPage.getSeq(), snapshotSeq));
		}

		String resumeCursor = null;
		if (!hasMore) {
			long resumeSeq = pageMessages.isEmpty()
					? cursor.position()
					: pageMessages.get(pageMessages.size() - 1).getSeq();
			resumeCursor = cursors.encode(new MessageCursor(
					Direction.SYNC, userId, conversationId, resumeSeq, Math.max(snapshotSeq, resumeSeq)));
		}

		return new ConversationMessagePage(items, nextCursor, resumeCursor);
	}

	private MessageCursor decodeSyncCursor(String rawCursor, Long userId, Long conversationId) {
		try {
			Optional<MessageCursor> decoded = cursors.decode(rawCursor, Direction.SYNC, userId, conversationId);
			return decoded.orElseThrow(MessageHistoryService::cursorResetRequired);
		} catch (ApiException ex) {
			if (ex.getCode() == ErrorCode.CURSOR_RESET_REQUIRED) {
				throw ex;
			}
			throw cursorResetRequired();
		} catch (IllegalArgumentException ex) {
			throw cursorResetRequired();
		}
	}

	private static ApiException cursorResetRequired() {
		return new ApiException(
				HttpStatus.CONFLICT,
				ErrorCode.CURSOR_RESET_REQUIRED,
				"Con trỏ đồng bộ không còn hợp lệ hoặc đã hết hạn. Vui lòng tải lại lịch sử.");
	}

	/** Contract chỉ cho mã {@code ACCESS_DENIED} ở API này, kể cả khi tài khoản bị khóa hoặc phòng không tồn tại. */
	private void requireReadable(Long userId, Long conversationId) {
		if (!users.isActive(userId) || !conversations.isMember(conversationId, userId)) {
			throw new ApiException(HttpStatus.FORBIDDEN, ErrorCode.ACCESS_DENIED, ApiErrors.messageFor(403));
		}
	}
}