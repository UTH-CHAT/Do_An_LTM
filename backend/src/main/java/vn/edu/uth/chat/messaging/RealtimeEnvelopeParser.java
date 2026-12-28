package vn.edu.uth.chat.messaging;

import java.nio.ByteBuffer;
import java.nio.charset.CharacterCodingException;
import java.nio.charset.CodingErrorAction;
import java.nio.charset.StandardCharsets;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;

import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Kiểm và đọc payload JSON thô theo {@code asyncapi-envelope.schema.json} ({@code week2Inbound}).
 * Kiểm kích thước UTF-8 trước khi parse JSON, không nhận trường lạ và không tự ép kiểu.
 */
final class RealtimeEnvelopeParser {

	static final int MAX_BODY_BYTES = 32 * 1024;

	static final int MAX_TEXT_CODE_POINTS = 4000;

	private static final Set<String> PING_FIELDS = Set.of("protocolVersion", "type", "requestId", "conversationId",
			"payload");

	private static final Set<String> MESSAGE_FIELDS = Set.of("protocolVersion", "type", "requestId", "messageId",
			"conversationId", "payload");

	private static final Set<String> MESSAGE_PAYLOAD_FIELDS = Set.of("text");

	private static final Set<String> RECEIPT_PAYLOAD_FIELDS = Set.of("status");

	private static final Pattern POSITIVE_ID = Pattern.compile("^[1-9][0-9]*$");

	private static final Pattern UUID_PATTERN = Pattern
		.compile("^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$");

	private static final int MAX_CONVERSATION_ID_LEN = 64;

	private final JsonMapper json;

	RealtimeEnvelopeParser(JsonMapper json) {
		this.json = json;
	}

	sealed interface ParsedPing permits ParsedPing.Ok, ParsedPing.Invalid {

		record Ok(String requestId) implements ParsedPing {
		}

		record Invalid(String requestId, RealtimeErrorCode code, String message) implements ParsedPing {
		}
	}

	sealed interface ParsedMessage permits ParsedMessage.Ok, ParsedMessage.Invalid {

		record Ok(String requestId, String messageId, Long conversationId, String text) implements ParsedMessage {
		}

		record Invalid(String requestId, RealtimeErrorCode code, String message) implements ParsedMessage {
		}
	}

	sealed interface ParsedReceipt permits ParsedReceipt.Ok, ParsedReceipt.Invalid {

		record Ok(String requestId, String messageId, Long conversationId, String status) implements ParsedReceipt {
		}

		record Invalid(String requestId, RealtimeErrorCode code, String message) implements ParsedReceipt {
		}
	}

	ParsedPing parsePing(byte[] rawBytes) {
		JsonNode root;
		try {
			root = readValidatedRoot(rawBytes);
		}
		catch (ParseFailure ex) {
			return new ParsedPing.Invalid(ex.requestId, ex.code, ex.message);
		}

		String requestId = extractValidUuidOrNew(root.get("requestId"));
		try {
			validateVersionAndType(root, RealtimeEnvelope.TYPE_PING, requestId);
			if (!isValidUuid(root.get("requestId"))) {
				throw new ParseFailure(requestId, RealtimeErrorCode.INVALID_ENVELOPE,
						"requestId phải là UUID hợp lệ.");
			}
			if (!PING_FIELDS.equals(Set.copyOf(root.propertyNames()))) {
				throw new ParseFailure(requestId, RealtimeErrorCode.INVALID_ENVELOPE,
						"Bản tin PING không đúng cấu trúc envelope.");
			}
			JsonNode conversationId = root.get("conversationId");
			if (!conversationId.isString()
					|| !RealtimeEnvelope.CONTROL_CONVERSATION.equals(conversationId.stringValue())) {
				throw new ParseFailure(requestId, RealtimeErrorCode.INVALID_ENVELOPE,
						"conversationId của PING phải là _control.");
			}
			JsonNode payload = root.get("payload");
			if (!payload.isObject() || !payload.isEmpty()) {
				throw new ParseFailure(requestId, RealtimeErrorCode.INVALID_ENVELOPE,
						"payload của PING phải là đối tượng rỗng.");
			}
			return new ParsedPing.Ok(root.get("requestId").stringValue());
		}
		catch (ParseFailure ex) {
			return new ParsedPing.Invalid(ex.requestId, ex.code, ex.message);
		}
	}

	ParsedMessage parseMessage(byte[] rawBytes) {
		JsonNode root;
		try {
			root = readValidatedRoot(rawBytes);
		}
		catch (ParseFailure ex) {
			return new ParsedMessage.Invalid(ex.requestId, ex.code, ex.message);
		}

		String requestId = extractValidUuidOrNew(root.get("requestId"));
		try {
			validateVersionAndType(root, RealtimeEnvelope.TYPE_MESSAGE, requestId);
			if (!isValidUuid(root.get("requestId"))) {
				throw new ParseFailure(requestId, RealtimeErrorCode.INVALID_ENVELOPE,
						"requestId phải là UUID hợp lệ.");
			}
			if (!MESSAGE_FIELDS.equals(Set.copyOf(root.propertyNames()))) {
				throw new ParseFailure(requestId, RealtimeErrorCode.INVALID_ENVELOPE,
						"Bản tin MESSAGE không đúng cấu trúc envelope.");
			}
			JsonNode messageIdNode = root.get("messageId");
			if (!isValidUuid(messageIdNode)) {
				throw new ParseFailure(requestId, RealtimeErrorCode.INVALID_ENVELOPE,
						"messageId phải là UUID hợp lệ.");
			}
			Long conversationId = parseConversationId(root.get("conversationId"), requestId);
			String text = parseText(root.get("payload"), requestId);
			return new ParsedMessage.Ok(root.get("requestId").stringValue(), messageIdNode.stringValue(),
					conversationId, text);
		}
		catch (ParseFailure ex) {
			return new ParsedMessage.Invalid(ex.requestId, ex.code, ex.message);
		}
	}

	ParsedReceipt parseReceiptUpdate(byte[] rawBytes) {
		JsonNode root;
		try {
			root = readValidatedRoot(rawBytes);
		}
		catch (ParseFailure ex) {
			return new ParsedReceipt.Invalid(ex.requestId, ex.code, ex.message);
		}

		String requestId = extractValidUuidOrNew(root.get("requestId"));
		try {
			validateVersionAndType(root, RealtimeEnvelope.TYPE_RECEIPT_UPDATE, requestId);
			if (!isValidUuid(root.get("requestId"))) {
				throw new ParseFailure(requestId, RealtimeErrorCode.INVALID_ENVELOPE,
						"requestId phải là UUID hợp lệ.");
			}
			if (!MESSAGE_FIELDS.equals(Set.copyOf(root.propertyNames()))) {
				throw new ParseFailure(requestId, RealtimeErrorCode.INVALID_ENVELOPE,
						"Bản tin RECEIPT_UPDATE không đúng cấu trúc envelope.");
			}
			JsonNode messageIdNode = root.get("messageId");
			if (!isValidUuid(messageIdNode)) {
				throw new ParseFailure(requestId, RealtimeErrorCode.INVALID_ENVELOPE,
						"messageId phải là UUID hợp lệ.");
			}
			Long conversationId = parseConversationId(root.get("conversationId"), requestId);
			String status = parseReceiptStatus(root.get("payload"), requestId);
			return new ParsedReceipt.Ok(root.get("requestId").stringValue(), messageIdNode.stringValue(),
					conversationId, status);
		}
		catch (ParseFailure ex) {
			return new ParsedReceipt.Invalid(ex.requestId, ex.code, ex.message);
		}
	}

	private static String parseReceiptStatus(JsonNode payload, String requestId) throws ParseFailure {
		if (payload == null || !payload.isObject()
				|| !RECEIPT_PAYLOAD_FIELDS.equals(Set.copyOf(payload.propertyNames()))) {
			throw new ParseFailure(requestId, RealtimeErrorCode.INVALID_ENVELOPE,
					"payload của RECEIPT_UPDATE chỉ được chứa trường status.");
		}
		JsonNode statusNode = payload.get("status");
		if (statusNode == null || !statusNode.isString()) {
			throw new ParseFailure(requestId, RealtimeErrorCode.INVALID_ENVELOPE,
					"payload.status phải là chuỗi ký tự.");
		}
		String status = statusNode.stringValue();
		if (!RealtimeEnvelope.RECEIPT_STATUS_READ.equals(status)) {
			throw new ParseFailure(requestId, RealtimeErrorCode.INVALID_ENVELOPE,
					"payload.status hiện chỉ hỗ trợ READ.");
		}
		return status;
	}

	private JsonNode readValidatedRoot(byte[] rawBytes) throws ParseFailure {
		if (rawBytes == null || rawBytes.length == 0) {
			throw new ParseFailure(newRequestId(), RealtimeErrorCode.INVALID_ENVELOPE,
					"Nội dung bản tin không được để trống.");
		}
		if (rawBytes.length > MAX_BODY_BYTES) {
			throw new ParseFailure(newRequestId(), RealtimeErrorCode.MESSAGE_TOO_LARGE,
					"Bản tin vượt quá giới hạn 32 KiB.");
		}
		String utf8 = decodeStrictUtf8(rawBytes);
		JsonNode root;
		try {
			root = json.readTree(utf8);
		}
		catch (JacksonException ex) {
			throw new ParseFailure(newRequestId(), RealtimeErrorCode.INVALID_ENVELOPE, "JSON không hợp lệ.");
		}
		if (root == null || !root.isObject()) {
			throw new ParseFailure(newRequestId(), RealtimeErrorCode.INVALID_ENVELOPE,
					"Bản tin phải là đối tượng JSON.");
		}
		return root;
	}

	private static String decodeStrictUtf8(byte[] bytes) throws ParseFailure {
		try {
			return StandardCharsets.UTF_8.newDecoder()
				.onMalformedInput(CodingErrorAction.REPORT)
				.onUnmappableCharacter(CodingErrorAction.REPORT)
				.decode(ByteBuffer.wrap(bytes))
				.toString();
		}
		catch (CharacterCodingException ex) {
			throw new ParseFailure(newRequestId(), RealtimeErrorCode.INVALID_ENVELOPE, "Bản tin phải mã hóa UTF-8.");
		}
	}

	private static void validateVersionAndType(JsonNode root, String expectedType, String requestId)
			throws ParseFailure {
		JsonNode version = root.get("protocolVersion");
		if (version == null || !version.isString()) {
			throw new ParseFailure(requestId, RealtimeErrorCode.INVALID_ENVELOPE,
					"Thiếu hoặc sai kiểu protocolVersion.");
		}
		if (!RealtimeEnvelope.PROTOCOL_VERSION.equals(version.stringValue())) {
			throw new ParseFailure(requestId, RealtimeErrorCode.UNSUPPORTED_VERSION,
					"Phiên bản giao thức không được hỗ trợ.");
		}
		JsonNode type = root.get("type");
		if (type == null || !type.isString()) {
			throw new ParseFailure(requestId, RealtimeErrorCode.INVALID_ENVELOPE, "Thiếu hoặc sai kiểu type.");
		}
		if (!expectedType.equals(type.stringValue())) {
			throw new ParseFailure(requestId, RealtimeErrorCode.UNSUPPORTED_TYPE,
					"Loại bản tin không được hỗ trợ ở đích này.");
		}
	}

	private static Long parseConversationId(JsonNode node, String requestId) throws ParseFailure {
		if (node == null || !node.isString()) {
			throw new ParseFailure(requestId, RealtimeErrorCode.INVALID_ENVELOPE,
					"conversationId phải là chuỗi số nguyên dương.");
		}
		String raw = node.stringValue();
		if (raw.isEmpty() || raw.length() > MAX_CONVERSATION_ID_LEN || !POSITIVE_ID.matcher(raw).matches()) {
			throw new ParseFailure(requestId, RealtimeErrorCode.INVALID_ENVELOPE,
					"conversationId không hợp lệ.");
		}
		try {
			return Long.valueOf(raw);
		}
		catch (NumberFormatException ex) {
			throw new ParseFailure(requestId, RealtimeErrorCode.INVALID_ENVELOPE, "conversationId không hợp lệ.");
		}
	}

	private static String parseText(JsonNode payload, String requestId) throws ParseFailure {
		if (payload == null || !payload.isObject() || !MESSAGE_PAYLOAD_FIELDS.equals(Set.copyOf(payload.propertyNames()))) {
			throw new ParseFailure(requestId, RealtimeErrorCode.INVALID_ENVELOPE,
					"payload của MESSAGE chỉ được chứa trường text.");
		}
		JsonNode textNode = payload.get("text");
		if (textNode == null || !textNode.isString()) {
			throw new ParseFailure(requestId, RealtimeErrorCode.INVALID_ENVELOPE,
					"payload.text phải là chuỗi ký tự.");
		}
		String text = textNode.stringValue();
		int codePoints = text.codePointCount(0, text.length());
		if (codePoints == 0) {
			throw new ParseFailure(requestId, RealtimeErrorCode.INVALID_ENVELOPE,
					"Nội dung tin nhắn không được để trống.");
		}
		if (codePoints > MAX_TEXT_CODE_POINTS) {
			throw new ParseFailure(requestId, RealtimeErrorCode.MESSAGE_TOO_LARGE,
					"Nội dung tin nhắn vượt quá 4.000 ký tự.");
		}
		boolean hasNonWhitespace = text.codePoints().anyMatch(cp -> !Character.isWhitespace(cp));
		if (!hasNonWhitespace) {
			throw new ParseFailure(requestId, RealtimeErrorCode.INVALID_ENVELOPE,
					"Nội dung tin nhắn phải có ít nhất một ký tự khác khoảng trắng.");
		}
		return text;
	}

	private static boolean isValidUuid(JsonNode node) {
		return node != null && node.isString() && UUID_PATTERN.matcher(node.stringValue()).matches();
	}

	private static String extractValidUuidOrNew(JsonNode node) {
		return isValidUuid(node) ? node.stringValue() : newRequestId();
	}

	static String newRequestId() {
		return UUID.randomUUID().toString();
	}

	private static final class ParseFailure extends Exception {

		private final String requestId;

		private final RealtimeErrorCode code;

		private final String message;

		ParseFailure(String requestId, RealtimeErrorCode code, String message) {
			super(message);
			this.requestId = requestId;
			this.code = code;
			this.message = message;
		}
	}
}
