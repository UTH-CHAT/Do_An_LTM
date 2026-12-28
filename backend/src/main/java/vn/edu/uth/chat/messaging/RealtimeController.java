package vn.edu.uth.chat.messaging;

import java.time.Instant;
import java.time.Duration;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageHeaders;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.simp.SimpMessageHeaderAccessor;
import org.springframework.messaging.support.MessageHeaderAccessor;
import org.springframework.stereotype.Controller;
import org.springframework.util.MimeType;

import tools.jackson.databind.json.JsonMapper;
import vn.edu.uth.chat.messaging.MessagePersistenceService.MarkReadResult;
import vn.edu.uth.chat.messaging.MessagePersistenceService.SaveResult;
import vn.edu.uth.chat.messaging.RealtimeEnvelopeParser.ParsedMessage;
import vn.edu.uth.chat.messaging.RealtimeEnvelopeParser.ParsedPing;
import vn.edu.uth.chat.messaging.RealtimeEnvelopeParser.ParsedReceipt;

/**
 * Xử lý các frame STOMP gửi tới {@code /app/realtime/ping}, {@code /app/realtime/messages}
 * và {@code /app/realtime/receipts}.
 * Đọc trực tiếp {@code Message<byte[]>} để không qua converter mặc định, giúp kiểm đúng kích thước
 * UTF-8 thô (32 KiB) trước khi parse JSON và giữ nguyên tiếng Việt + emoji.
 */
@Controller
class RealtimeController {

	static final String PING_MAPPING = "/realtime/ping";

	static final String MESSAGES_MAPPING = "/realtime/messages";

	static final String RECEIPTS_MAPPING = "/realtime/receipts";

	static final String PING_DESTINATION = "/app" + PING_MAPPING;

	static final String MESSAGES_DESTINATION = "/app" + MESSAGES_MAPPING;

	static final String RECEIPTS_DESTINATION = "/app" + RECEIPTS_MAPPING;

	private static final Logger log = LoggerFactory.getLogger(RealtimeController.class);

	private final RealtimeEnvelopeParser parser;

	private final MessagePersistenceService persistence;

	private final RealtimePublisher publisher;

	private final WebSocketSessionRegistry sessions;

	RealtimeController(JsonMapper json, MessagePersistenceService persistence, RealtimePublisher publisher,
			WebSocketSessionRegistry sessions) {
		this.parser = new RealtimeEnvelopeParser(json);
		this.persistence = persistence;
		this.publisher = publisher;
		this.sessions = sessions;
	}

	@MessageMapping(PING_MAPPING)
	void handlePing(Message<byte[]> frame) {
		SimpMessageHeaderAccessor accessor = MessageHeaderAccessor.getAccessor(frame, SimpMessageHeaderAccessor.class);
		StompUserPrincipal principal = requirePrincipal(accessor);
		String sessionId = accessor != null ? accessor.getSessionId() : null;
		if (principal == null || sessionId == null) {
			return;
		}
		if (!isJsonContentType(frame.getHeaders())) {
			publisher.sendErrorToSession(principal.getName(), sessionId, RealtimeEnvelopeParser.newRequestId(),
					RealtimeErrorCode.INVALID_ENVELOPE, "Header content-type phải là application/json.");
			return;
		}
		switch (parser.parsePing(frame.getPayload())) {
			case ParsedPing.Ok ok ->
				publisher.sendToSession(principal.getName(), sessionId, RealtimeEnvelope.pong(ok.requestId()));
			case ParsedPing.Invalid invalid ->
				publisher.sendErrorToSession(principal.getName(), sessionId, invalid.requestId(), invalid.code(),
						invalid.message());
		}
	}

	@MessageMapping(MESSAGES_MAPPING)
	void handleMessage(Message<byte[]> frame) {
		SimpMessageHeaderAccessor accessor = MessageHeaderAccessor.getAccessor(frame, SimpMessageHeaderAccessor.class);
		StompUserPrincipal principal = requirePrincipal(accessor);
		String sessionId = accessor != null ? accessor.getSessionId() : null;
		if (principal == null || sessionId == null) {
			return;
		}
		if (!isJsonContentType(frame.getHeaders())) {
			publisher.sendErrorToSession(principal.getName(), sessionId, RealtimeEnvelopeParser.newRequestId(),
					RealtimeErrorCode.INVALID_ENVELOPE, "Header content-type phải là application/json.");
			return;
		}

		ParsedMessage parsed = parser.parseMessage(frame.getPayload());
		if (parsed instanceof ParsedMessage.Invalid invalid) {
			publisher.sendErrorToSession(principal.getName(), sessionId, invalid.requestId(), invalid.code(),
					invalid.message());
			return;
		}

		ParsedMessage.Ok ok = (ParsedMessage.Ok) parsed;
		SaveResult result;
		try {
			// BR-05: saveMessage() chỉ trả về SAU KHI transaction DB đã commit.
			result = persistence.saveMessage(principal.getUserId(), ok.conversationId(), ok.messageId(), ok.text());
		}
		catch (RuntimeException ex) {
			log.error("Failed to persist messageId={} conversationId={} userId={}", ok.messageId(),
					ok.conversationId(), principal.getUserId(), ex);
			publisher.sendErrorToSession(principal.getName(), sessionId, ok.requestId(),
					RealtimeErrorCode.TEMPORARY_FAILURE, "Không thể lưu tin nhắn lúc này. Vui lòng thử lại.");
			return;
		}

		switch (result) {
			case SaveResult.AccessDenied ignored ->
				publisher.sendErrorToSession(principal.getName(), sessionId, ok.requestId(),
						RealtimeErrorCode.ACCESS_DENIED, "Không thể gửi tin vào hội thoại này.");
			case SaveResult.Conflict ignored ->
				publisher.sendErrorToSession(principal.getName(), sessionId, ok.requestId(),
						RealtimeErrorCode.MESSAGE_ID_CONFLICT, "Mã tin nhắn đã tồn tại với nội dung khác.");
			case SaveResult.SessionUnavailable unavailable -> {
				publisher.sendErrorToSession(principal.getName(), sessionId, ok.requestId(),
						RealtimeErrorCode.ACCESS_DENIED, unavailable.message());
				sessions.closeAfter(sessionId, "Session unavailable", Duration.ofMillis(250));
			}
			case SaveResult.Replayed replayed -> {
				vn.edu.uth.chat.messaging.Message msg = replayed.message();
				publisher.sendToSession(principal.getName(), sessionId,
						RealtimeEnvelope.ackServer(ok.requestId(), msg.getClientMsgId(), msg.getConversationId(),
								msg.getCreatedAt()));
			}
			case SaveResult.Saved saved -> {
				vn.edu.uth.chat.messaging.Message msg = saved.message();
				Instant storedAt = msg.getCreatedAt();
				// Chỉ sau commit thành công mới phát ACK_SERVER cho session gửi và MESSAGE cho các tab/thiết bị khác
				// của người gửi lẫn các thành viên còn lại (loại trừ sessionId vừa gửi để không bị trùng).
				publisher.sendToSession(principal.getName(), sessionId,
						RealtimeEnvelope.ackServer(ok.requestId(), msg.getClientMsgId(), msg.getConversationId(),
								storedAt));
				RealtimeEnvelope event = RealtimeEnvelope.messageEvent(ok.requestId(), msg.getClientMsgId(),
						msg.getConversationId(), msg.getContent(), msg.getSenderId(), storedAt);
				publisher.fanoutMessage(saved.recipientIds(), event, msg.getConversationId(), sessionId);
			}
		}
	}

	@MessageMapping(RECEIPTS_MAPPING)
	void handleReceipt(Message<byte[]> frame) {
		SimpMessageHeaderAccessor accessor = MessageHeaderAccessor.getAccessor(frame, SimpMessageHeaderAccessor.class);
		StompUserPrincipal principal = requirePrincipal(accessor);
		String sessionId = accessor != null ? accessor.getSessionId() : null;
		if (principal == null || sessionId == null) {
			return;
		}
		if (!isJsonContentType(frame.getHeaders())) {
			publisher.sendErrorToSession(principal.getName(), sessionId, RealtimeEnvelopeParser.newRequestId(),
					RealtimeErrorCode.INVALID_ENVELOPE, "Header content-type phải là application/json.");
			return;
		}

		ParsedReceipt parsed = parser.parseReceiptUpdate(frame.getPayload());
		if (parsed instanceof ParsedReceipt.Invalid invalid) {
			publisher.sendErrorToSession(principal.getName(), sessionId, invalid.requestId(), invalid.code(),
					invalid.message());
			return;
		}

		ParsedReceipt.Ok ok = (ParsedReceipt.Ok) parsed;
		MarkReadResult result;
		try {
			result = persistence.markRead(principal.getUserId(), ok.conversationId(), ok.messageId());
		}
		catch (RuntimeException ex) {
			log.error("Failed to persist receipt messageId={} conversationId={} userId={}", ok.messageId(),
					ok.conversationId(), principal.getUserId(), ex);
			publisher.sendErrorToSession(principal.getName(), sessionId, ok.requestId(),
					RealtimeErrorCode.TEMPORARY_FAILURE, "Không thể cập nhật trạng thái đã đọc lúc này.");
			return;
		}

		switch (result) {
			case MarkReadResult.AccessDenied ignored ->
				publisher.sendErrorToSession(principal.getName(), sessionId, ok.requestId(),
						RealtimeErrorCode.ACCESS_DENIED, "Không thể cập nhật đã đọc cho hội thoại này.");
			case MarkReadResult.SessionUnavailable unavailable -> {
				publisher.sendErrorToSession(principal.getName(), sessionId, ok.requestId(),
						RealtimeErrorCode.ACCESS_DENIED, unavailable.message());
				sessions.closeAfter(sessionId, "Session unavailable", Duration.ofMillis(250));
			}
			case MarkReadResult.Unchanged ignored -> {
				// Mốc đã đọc đã ở hoặc vượt qua tin này: bỏ qua để không phát trùng.
			}
			case MarkReadResult.Updated updated -> {
				vn.edu.uth.chat.messaging.Message msg = updated.message();
				RealtimeEnvelope event = RealtimeEnvelope.receiptUpdate(ok.requestId(), msg.getClientMsgId(),
						msg.getConversationId(), ok.status(), principal.getUserId(), updated.occurredAt());
				publisher.fanoutMessage(updated.recipientIds(), event, msg.getConversationId(), sessionId);
			}
		}
	}

	private static StompUserPrincipal requirePrincipal(SimpMessageHeaderAccessor accessor) {
		return accessor != null && accessor.getUser() instanceof StompUserPrincipal principal ? principal : null;
	}

	private static boolean isJsonContentType(MessageHeaders headers) {
		Object value = headers.get(MessageHeaders.CONTENT_TYPE);
		if (value instanceof MimeType mime) {
			return "application".equalsIgnoreCase(mime.getType()) && "json".equalsIgnoreCase(mime.getSubtype());
		}
		if (value instanceof String str) {
			try {
				MimeType mime = MimeType.valueOf(str);
				return "application".equalsIgnoreCase(mime.getType()) && "json".equalsIgnoreCase(mime.getSubtype());
			}
			catch (IllegalArgumentException ex) {
				return false;
			}
		}
		return false;
	}
}
