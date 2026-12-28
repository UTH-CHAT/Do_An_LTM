package vn.edu.uth.chat.messaging;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.charset.StandardCharsets;
import java.util.UUID;

import org.junit.jupiter.api.Test;

import tools.jackson.databind.json.JsonMapper;
import vn.edu.uth.chat.messaging.RealtimeEnvelopeParser.ParsedMessage;
import vn.edu.uth.chat.messaging.RealtimeEnvelopeParser.ParsedPing;
import vn.edu.uth.chat.messaging.RealtimeEnvelopeParser.ParsedReceipt;

class RealtimeEnvelopeParserTests {

	private final RealtimeEnvelopeParser parser = new RealtimeEnvelopeParser(JsonMapper.builder().build());

	@Test
	void validPingPasses() {
		String reqId = UUID.randomUUID().toString();
		String json = """
				{
				  "protocolVersion": "1.0",
				  "type": "PING",
				  "requestId": "%s",
				  "conversationId": "_control",
				  "payload": {}
				}
				""".formatted(reqId);

		assertThat(parser.parsePing(utf8(json))).isEqualTo(new ParsedPing.Ok(reqId));
	}

	@Test
	void pingRejectsMessageIdAndNonEmptyPayloadAndWrongConversation() {
		String reqId = UUID.randomUUID().toString();
		String msgId = UUID.randomUUID().toString();

		String withMsgId = """
				{"protocolVersion":"1.0","type":"PING","requestId":"%s","messageId":"%s","conversationId":"_control","payload":{}}
				""".formatted(reqId, msgId);
		assertPingError(withMsgId, reqId, RealtimeErrorCode.INVALID_ENVELOPE);

		String withPayload = """
				{"protocolVersion":"1.0","type":"PING","requestId":"%s","conversationId":"_control","payload":{"x":1}}
				""".formatted(reqId);
		assertPingError(withPayload, reqId, RealtimeErrorCode.INVALID_ENVELOPE);

		String wrongConv = """
				{"protocolVersion":"1.0","type":"PING","requestId":"%s","conversationId":"101","payload":{}}
				""".formatted(reqId);
		assertPingError(wrongConv, reqId, RealtimeErrorCode.INVALID_ENVELOPE);
	}

	@Test
	void validVietnameseAndEmojiMessagePasses() {
		String reqId = UUID.randomUUID().toString();
		String msgId = UUID.randomUUID().toString();
		String text = "Chào nhóm UTH ăâđêôơư ĂÂĐÊÔƠƯ 👋🎉❤️🇻🇳";
		String json = """
				{
				  "protocolVersion": "1.0",
				  "type": "MESSAGE",
				  "requestId": "%s",
				  "messageId": "%s",
				  "conversationId": "101",
				  "payload": { "text": "%s" }
				}
				""".formatted(reqId, msgId, text);

		assertThat(parser.parseMessage(utf8(json))).isEqualTo(new ParsedMessage.Ok(reqId, msgId, 101L, text));
	}

	@Test
	void messageCountsUnicodeCodePointsNotUtf16Units() {
		String reqId = UUID.randomUUID().toString();
		String msgId = UUID.randomUUID().toString();
		String exact4000Emoji = "👋".repeat(4000);
		String jsonOk = """
				{"protocolVersion":"1.0","type":"MESSAGE","requestId":"%s","messageId":"%s","conversationId":"101","payload":{"text":"%s"}}
				""".formatted(reqId, msgId, exact4000Emoji);
		assertThat(parser.parseMessage(utf8(jsonOk)))
			.isEqualTo(new ParsedMessage.Ok(reqId, msgId, 101L, exact4000Emoji));

		String tooLongEmoji = "👋".repeat(4001);
		String jsonTooLong = """
				{"protocolVersion":"1.0","type":"MESSAGE","requestId":"%s","messageId":"%s","conversationId":"101","payload":{"text":"%s"}}
				""".formatted(reqId, msgId, tooLongEmoji);
		assertMessageError(jsonTooLong, reqId, RealtimeErrorCode.MESSAGE_TOO_LARGE);
	}

	@Test
	void rawBodyLargerThan32KiBIsRejectedBeforeJsonParse() {
		byte[] oversized = new byte[RealtimeEnvelopeParser.MAX_BODY_BYTES + 1];
		ParsedMessage parsed = parser.parseMessage(oversized);
		assertThat(parsed).isInstanceOf(ParsedMessage.Invalid.class);
		ParsedMessage.Invalid invalid = (ParsedMessage.Invalid) parsed;
		assertThat(invalid.code()).isEqualTo(RealtimeErrorCode.MESSAGE_TOO_LARGE);
		assertThat(UUID.fromString(invalid.requestId())).isNotNull();
	}

	@Test
	void messageRejectsBlankTextExtraFieldsWrongTypeWrongVersionAndBadConversationId() {
		String reqId = UUID.randomUUID().toString();
		String msgId = UUID.randomUUID().toString();

		assertMessageError("""
				{"protocolVersion":"1.0","type":"MESSAGE","requestId":"%s","messageId":"%s","conversationId":"101","payload":{"text":"   \\t\\n"}}
				""".formatted(reqId, msgId), reqId, RealtimeErrorCode.INVALID_ENVELOPE);

		assertMessageError("""
				{"protocolVersion":"1.0","type":"MESSAGE","requestId":"%s","messageId":"%s","conversationId":"101","payload":{"text":"hi","senderId":"1"}}
				""".formatted(reqId, msgId), reqId, RealtimeErrorCode.INVALID_ENVELOPE);

		assertMessageError("""
				{"protocolVersion":"1.0","type":"ACK_PERSISTED","requestId":"%s","messageId":"%s","conversationId":"101","payload":{"persistedAt":"2026-12-21T08:30:00Z"}}
				""".formatted(reqId, msgId), reqId, RealtimeErrorCode.UNSUPPORTED_TYPE);

		assertMessageError("""
				{"protocolVersion":"2.0","type":"MESSAGE","requestId":"%s","messageId":"%s","conversationId":"101","payload":{"text":"hi"}}
				""".formatted(reqId, msgId), reqId, RealtimeErrorCode.UNSUPPORTED_VERSION);

		assertMessageError("""
				{"protocolVersion":"1.0","type":"MESSAGE","requestId":"%s","messageId":"%s","conversationId":"0101","payload":{"text":"hi"}}
				""".formatted(reqId, msgId), reqId, RealtimeErrorCode.INVALID_ENVELOPE);

		assertMessageError("""
				{"protocolVersion":"1.0","type":"MESSAGE","requestId":"%s","messageId":"%s","conversationId":101,"payload":{"text":"hi"}}
				""".formatted(reqId, msgId), reqId, RealtimeErrorCode.INVALID_ENVELOPE);
	}

	@Test
	void malformedJsonAndInvalidUtf8ReturnInvalidEnvelopeWithGeneratedRequestId() {
		ParsedMessage badJson = parser.parseMessage(utf8("{not-json"));
		assertThat(badJson).isInstanceOf(ParsedMessage.Invalid.class);
		assertThat(((ParsedMessage.Invalid) badJson).code()).isEqualTo(RealtimeErrorCode.INVALID_ENVELOPE);
		assertThat(UUID.fromString(((ParsedMessage.Invalid) badJson).requestId())).isNotNull();

		ParsedMessage badUtf8 = parser.parseMessage(new byte[] { (byte) 0xFF, (byte) 0xFE });
		assertThat(badUtf8).isInstanceOf(ParsedMessage.Invalid.class);
		assertThat(((ParsedMessage.Invalid) badUtf8).code()).isEqualTo(RealtimeErrorCode.INVALID_ENVELOPE);
	}

	@Test
	void validReceiptUpdatePasses() {
		String reqId = UUID.randomUUID().toString();
		String msgId = UUID.randomUUID().toString();
		String json = """
				{
				  "protocolVersion": "1.0",
				  "type": "RECEIPT_UPDATE",
				  "requestId": "%s",
				  "messageId": "%s",
				  "conversationId": "101",
				  "payload": { "status": "READ" }
				}
				""".formatted(reqId, msgId);

		assertThat(parser.parseReceiptUpdate(utf8(json)))
			.isEqualTo(new ParsedReceipt.Ok(reqId, msgId, 101L, "READ"));
	}

	@Test
	void receiptUpdateRejectsInvalidStatusExtraFieldsAndBadType() {
		String reqId = UUID.randomUUID().toString();
		String msgId = UUID.randomUUID().toString();

		assertReceiptError("""
				{"protocolVersion":"1.0","type":"RECEIPT_UPDATE","requestId":"%s","messageId":"%s","conversationId":"101","payload":{"status":"DELIVERED"}}
				""".formatted(reqId, msgId), reqId, RealtimeErrorCode.INVALID_ENVELOPE);

		assertReceiptError("""
				{"protocolVersion":"1.0","type":"RECEIPT_UPDATE","requestId":"%s","messageId":"%s","conversationId":"101","payload":{"status":"READ","userId":"2"}}
				""".formatted(reqId, msgId), reqId, RealtimeErrorCode.INVALID_ENVELOPE);

		assertReceiptError("""
				{"protocolVersion":"1.0","type":"MESSAGE","requestId":"%s","messageId":"%s","conversationId":"101","payload":{"status":"READ"}}
				""".formatted(reqId, msgId), reqId, RealtimeErrorCode.UNSUPPORTED_TYPE);
	}

	private void assertReceiptError(String json, String expectedRequestId, RealtimeErrorCode expectedCode) {
		ParsedReceipt parsed = parser.parseReceiptUpdate(utf8(json));
		assertThat(parsed).isInstanceOf(ParsedReceipt.Invalid.class);
		ParsedReceipt.Invalid invalid = (ParsedReceipt.Invalid) parsed;
		assertThat(invalid.requestId()).isEqualTo(expectedRequestId);
		assertThat(invalid.code()).isEqualTo(expectedCode);
	}

	private void assertPingError(String json, String expectedRequestId, RealtimeErrorCode expectedCode) {
		ParsedPing parsed = parser.parsePing(utf8(json));
		assertThat(parsed).isInstanceOf(ParsedPing.Invalid.class);
		ParsedPing.Invalid invalid = (ParsedPing.Invalid) parsed;
		assertThat(invalid.requestId()).isEqualTo(expectedRequestId);
		assertThat(invalid.code()).isEqualTo(expectedCode);
	}

	private void assertMessageError(String json, String expectedRequestId, RealtimeErrorCode expectedCode) {
		ParsedMessage parsed = parser.parseMessage(utf8(json));
		assertThat(parsed).isInstanceOf(ParsedMessage.Invalid.class);
		ParsedMessage.Invalid invalid = (ParsedMessage.Invalid) parsed;
		assertThat(invalid.requestId()).isEqualTo(expectedRequestId);
		assertThat(invalid.code()).isEqualTo(expectedCode);
	}

	private static byte[] utf8(String value) {
		return value.getBytes(StandardCharsets.UTF_8);
	}
}
