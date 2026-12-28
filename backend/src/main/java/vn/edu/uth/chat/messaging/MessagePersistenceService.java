package vn.edu.uth.chat.messaging;

import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Optional;
import java.util.OptionalLong;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

import vn.edu.uth.chat.common.error.ApiException;
import vn.edu.uth.chat.conversation.ConversationService;
import vn.edu.uth.chat.user.UserService;

/**
 * Lưu tin nhắn theo quy tắc BR-05: chỉ trả kết quả để phát {@code ACK_SERVER} và {@code MESSAGE}
 * sau khi transaction ghi MySQL đã commit thành công.
 * <p>
 * Thứ tự bắt buộc trong transaction: kiểm trạng thái người dùng → kiểm hội thoại và quyền thành viên
 * → kiểm trùng {@code client_msg_id} → cấp seq (khóa dòng hội thoại) → ghi DB → commit.
 */
@Service
class MessagePersistenceService {

	sealed interface SaveResult
			permits SaveResult.Saved, SaveResult.Replayed, SaveResult.AccessDenied, SaveResult.SessionUnavailable,
			SaveResult.Conflict {

		record Saved(Message message, List<Long> recipientIds) implements SaveResult {
		}

		record Replayed(Message message) implements SaveResult {
		}

		record AccessDenied() implements SaveResult {
		}

		record SessionUnavailable(String errorCode, String message) implements SaveResult {
		}

		record Conflict() implements SaveResult {
		}
	}

	sealed interface MarkReadResult
			permits MarkReadResult.Updated, MarkReadResult.Unchanged, MarkReadResult.AccessDenied,
			MarkReadResult.SessionUnavailable {

		record Updated(Message message, Instant occurredAt, List<Long> recipientIds) implements MarkReadResult {
		}

		record Unchanged() implements MarkReadResult {
		}

		record AccessDenied() implements MarkReadResult {
		}

		record SessionUnavailable(String errorCode, String message) implements MarkReadResult {
		}
	}

	private final MessageRepository messages;

	private final ConversationService conversations;

	private final UserService users;

	private final TransactionTemplate writeTx;

	private final TransactionTemplate readTx;

	private final Clock clock;

	@Autowired
	MessagePersistenceService(MessageRepository messages, ConversationService conversations, UserService users,
			PlatformTransactionManager txManager) {
		this(messages, conversations, users, txManager, Clock.systemUTC());
	}

	MessagePersistenceService(MessageRepository messages, ConversationService conversations, UserService users,
			PlatformTransactionManager txManager, Clock clock) {
		this.messages = messages;
		this.conversations = conversations;
		this.users = users;
		this.clock = clock;

		this.writeTx = new TransactionTemplate(txManager);
		this.writeTx.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);

		this.readTx = new TransactionTemplate(txManager);
		this.readTx.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
		this.readTx.setReadOnly(true);
	}

	SaveResult saveMessage(Long senderId, Long conversationId, String clientMsgId, String text) {
		try {
			return writeTx.execute(status -> writeWithinTx(senderId, conversationId, clientMsgId, text));
		}
		catch (DataIntegrityViolationException ex) {
			// Hai request song song cùng client_msg_id: đọc lại trong transaction sạch để phân biệt replay vs conflict.
			return readTx.execute(status -> resolveDuplicate(senderId, conversationId, clientMsgId, text));
		}
	}

	MarkReadResult markRead(Long readerId, Long conversationId, String clientMsgId) {
		return writeTx.execute(status -> markReadWithinTx(readerId, conversationId, clientMsgId));
	}

	private MarkReadResult markReadWithinTx(Long readerId, Long conversationId, String clientMsgId) {
		try {
			users.getCurrentUser(readerId.toString());
		}
		catch (ApiException ex) {
			return new MarkReadResult.SessionUnavailable(ex.getCode().name(), ex.getMessage());
		}

		if (!conversations.isMember(conversationId, readerId)) {
			return new MarkReadResult.AccessDenied();
		}

		Optional<Message> target = messages.findByClientMsgId(clientMsgId);
		if (target.isEmpty() || !conversationId.equals(target.get().getConversationId())) {
			return new MarkReadResult.AccessDenied();
		}

		Message message = target.get();
		Instant occurredAt = clock.instant().truncatedTo(ChronoUnit.SECONDS);
		boolean advanced = conversations.advanceLastReadSeq(conversationId, readerId, message.getSeq(), occurredAt);
		if (!advanced) {
			return new MarkReadResult.Unchanged();
		}

		List<Long> recipients = conversations.getMemberIds(conversationId);
		return new MarkReadResult.Updated(message, occurredAt, recipients);
	}

	private SaveResult writeWithinTx(Long senderId, Long conversationId, String clientMsgId, String text) {
		try {
			users.getCurrentUser(senderId.toString());
		}
		catch (ApiException ex) {
			return new SaveResult.SessionUnavailable(ex.getCode().name(), ex.getMessage());
		}

		if (!conversations.isMember(conversationId, senderId)) {
			return new SaveResult.AccessDenied();
		}

		Optional<Message> existing = messages.findByClientMsgId(clientMsgId);
		if (existing.isPresent()) {
			return evaluateExisting(existing.get(), senderId, conversationId, text);
		}

		OptionalLong seq = conversations.allocateNextSeq(conversationId);
		if (seq.isEmpty()) {
			return new SaveResult.AccessDenied();
		}

		// Lấy giờ sau khi đã giữ khóa, để thứ tự thời gian khớp thứ tự seq.
		Instant storedAt = clock.instant().truncatedTo(ChronoUnit.SECONDS);
		Message saved = messages
			.saveAndFlush(new Message(clientMsgId, conversationId, senderId, text, storedAt, seq.getAsLong()));

		List<Long> recipients = conversations.getMemberIds(conversationId);
		return new SaveResult.Saved(saved, recipients);
	}

	private SaveResult resolveDuplicate(Long senderId, Long conversationId, String clientMsgId, String text) {
		try {
			users.getCurrentUser(senderId.toString());
		}
		catch (ApiException ex) {
			return new SaveResult.SessionUnavailable(ex.getCode().name(), ex.getMessage());
		}

		if (!conversations.isMember(conversationId, senderId)) {
			return new SaveResult.AccessDenied();
		}

		return messages.findByClientMsgId(clientMsgId)
			.map(existing -> evaluateExisting(existing, senderId, conversationId, text))
			.orElseGet(SaveResult.Conflict::new);
	}

	private static SaveResult evaluateExisting(Message existing, Long senderId, Long conversationId, String text) {
		boolean matches = existing.getSenderId().equals(senderId) && existing.getConversationId().equals(conversationId)
				&& existing.getContent().equals(text);
		return matches ? new SaveResult.Replayed(existing) : new SaveResult.Conflict();
	}
}
