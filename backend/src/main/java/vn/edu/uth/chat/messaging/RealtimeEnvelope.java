package vn.edu.uth.chat.messaging;

import java.time.Instant;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.LinkedHashMap;
import java.util.Map;

import com.fasterxml.jackson.annotation.JsonInclude;

/**
 * Envelope chuẩn theo {@code docs/contracts/asyncapi-envelope.schema.json} ({@code protocolVersion: "1.0"}).
 * {@code messageId} luôn được bỏ qua (không ghi {@code null}) với {@code PING}, {@code PONG}, {@code ERROR}.
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record RealtimeEnvelope(
		String protocolVersion,
		String type,
		String requestId,
		String messageId,
		String conversationId,
		Map<String, Object> payload) {

	public static final String PROTOCOL_VERSION = "1.0";

	public static final String CONTROL_CONVERSATION = "_control";

	public static final String TYPE_PING = "PING";

	public static final String TYPE_PONG = "PONG";

	public static final String TYPE_MESSAGE = "MESSAGE";

	public static final String TYPE_ACK_SERVER = "ACK_SERVER";

	public static final String TYPE_RECEIPT_UPDATE = "RECEIPT_UPDATE";

	public static final String RECEIPT_STATUS_READ = "READ";

	public static final String TYPE_FRIENDSHIP_UPDATE = "FRIENDSHIP_UPDATE";

	public static final String TYPE_ERROR = "ERROR";

	private static final DateTimeFormatter UTC_ISO_SECONDS = DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm:ss'Z'")
		.withZone(ZoneOffset.UTC);

	public static RealtimeEnvelope pong(String requestId) {
		return new RealtimeEnvelope(PROTOCOL_VERSION, TYPE_PONG, requestId, null, CONTROL_CONVERSATION, Map.of());
	}

	public static RealtimeEnvelope ackServer(String requestId, String messageId, Long conversationId,
			Instant storedAt) {
		return new RealtimeEnvelope(PROTOCOL_VERSION, TYPE_ACK_SERVER, requestId, messageId, conversationId.toString(),
				Map.of("storedAt", formatUtc(storedAt)));
	}

	public static RealtimeEnvelope messageEvent(String requestId, String messageId, Long conversationId,
			String text, Long senderId, Instant sentAt) {
		Map<String, Object> payload = new LinkedHashMap<>();
		payload.put("text", text);
		payload.put("senderId", senderId.toString());
		payload.put("sentAt", formatUtc(sentAt));
		return new RealtimeEnvelope(PROTOCOL_VERSION, TYPE_MESSAGE, requestId, messageId, conversationId.toString(),
				payload);
	}

	public static RealtimeEnvelope receiptUpdate(String requestId, String messageId, Long conversationId,
			String status, Long userId, Instant occurredAt) {
		Map<String, Object> payload = new LinkedHashMap<>();
		payload.put("status", status);
		payload.put("userId", userId.toString());
		payload.put("occurredAt", formatUtc(occurredAt));
		return new RealtimeEnvelope(PROTOCOL_VERSION, TYPE_RECEIPT_UPDATE, requestId, messageId,
				conversationId.toString(), payload);
	}

	public static RealtimeEnvelope friendshipUpdate(String requestId, String action, String friendRequestId,
			Long actorId, Map<String, Object> otherUser, Instant occurredAt) {
		Map<String, Object> payload = new LinkedHashMap<>();
		payload.put("action", action);
		payload.put("requestId", friendRequestId);
		payload.put("actorId", actorId.toString());
		payload.put("user", otherUser);
		payload.put("occurredAt", formatUtc(occurredAt));
		return new RealtimeEnvelope(PROTOCOL_VERSION, TYPE_FRIENDSHIP_UPDATE, requestId, null, CONTROL_CONVERSATION,
				payload);
	}

	public static RealtimeEnvelope error(String requestId, RealtimeErrorCode code, String message) {
		Map<String, Object> payload = new LinkedHashMap<>();
		payload.put("code", code.name());
		payload.put("message", message);
		payload.put("retryable", code.isRetryable());
		return new RealtimeEnvelope(PROTOCOL_VERSION, TYPE_ERROR, requestId, null, CONTROL_CONVERSATION, payload);
	}

	public static String formatUtc(Instant instant) {
		return UTC_ISO_SECONDS.format(instant);
	}
}
