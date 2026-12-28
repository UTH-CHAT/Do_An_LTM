package vn.edu.uth.chat.messaging;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.mockito.InOrder;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.messaging.MessageHeaders;
import org.springframework.messaging.simp.SimpMessageHeaderAccessor;
import org.springframework.messaging.simp.SimpMessageType;
import org.springframework.messaging.support.MessageBuilder;

import tools.jackson.databind.json.JsonMapper;
import vn.edu.uth.chat.messaging.MessagePersistenceService.MarkReadResult;
import vn.edu.uth.chat.messaging.MessagePersistenceService.SaveResult;

class RealtimeControllerTests {

	private final MessagePersistenceService persistence = mock(MessagePersistenceService.class);

	private final RealtimePublisher publisher = mock(RealtimePublisher.class);

	private final WebSocketSessionRegistry sessions = mock(WebSocketSessionRegistry.class);

	private final RealtimeController controller = new RealtimeController(JsonMapper.builder().build(), persistence,
			publisher, sessions);

	@Test
	void pingRespondsWithPongMatchingRequestId() {
		String reqId = UUID.randomUUID().toString();
		byte[] body = """
				{"protocolVersion":"1.0","type":"PING","requestId":"%s","conversationId":"_control","payload":{}}
				""".formatted(reqId).getBytes(StandardCharsets.UTF_8);

		controller.handlePing(frame(body, "application/json", 1L, "s1"));

		ArgumentCaptor<RealtimeEnvelope> captor = ArgumentCaptor.forClass(RealtimeEnvelope.class);
		verify(publisher).sendToSession(eq("1"), eq("s1"), captor.capture());
		RealtimeEnvelope pong = captor.getValue();
		assertThat(pong.protocolVersion()).isEqualTo("1.0");
		assertThat(pong.type()).isEqualTo("PONG");
		assertThat(pong.requestId()).isEqualTo(reqId);
		assertThat(pong.messageId()).isNull();
		assertThat(pong.conversationId()).isEqualTo("_control");
		assertThat(pong.payload()).isEmpty();
	}

	@Test
	void validMessageCommitsBeforePublishingAckAndFanoutWithVietnameseAndEmoji() {
		String reqId = UUID.randomUUID().toString();
		String msgId = UUID.randomUUID().toString();
		String text = "Xin chào B! Tiếng Việt có dấu: ăâđêôơư 👋🔥";
		Instant storedAt = Instant.parse("2026-12-24T01:00:00Z");
		Message saved = new Message(msgId, 101L, 1L, text, storedAt, 1L);
		when(persistence.saveMessage(1L, 101L, msgId, text)).thenReturn(new SaveResult.Saved(saved, List.of(1L, 2L)));

		controller.handleMessage(frame(messageJson(reqId, msgId, "101", text), "application/json", 1L, "s1"));

		InOrder order = inOrder(persistence, publisher);
		order.verify(persistence).saveMessage(1L, 101L, msgId, text);
		ArgumentCaptor<RealtimeEnvelope> ackCaptor = ArgumentCaptor.forClass(RealtimeEnvelope.class);
		order.verify(publisher).sendToSession(eq("1"), eq("s1"), ackCaptor.capture());
		ArgumentCaptor<RealtimeEnvelope> eventCaptor = ArgumentCaptor.forClass(RealtimeEnvelope.class);
		order.verify(publisher).fanoutMessage(eq(List.of(1L, 2L)), eventCaptor.capture(), eq(101L), eq("s1"));

		assertThat(ackCaptor.getValue().type()).isEqualTo("ACK_SERVER");
		assertThat(ackCaptor.getValue().requestId()).isEqualTo(reqId);
		assertThat(ackCaptor.getValue().messageId()).isEqualTo(msgId);
		assertThat(ackCaptor.getValue().payload()).isEqualTo(Map.of("storedAt", "2026-12-24T01:00:00Z"));

		assertThat(eventCaptor.getValue().type()).isEqualTo("MESSAGE");
		assertThat(eventCaptor.getValue().payload()).containsEntry("text", text)
			.containsEntry("senderId", "1")
			.containsEntry("sentAt", "2026-12-24T01:00:00Z");
	}

	@Test
	void dbFailureSendsTemporaryFailureAndNeverBroadcasts() {
		String reqId = UUID.randomUUID().toString();
		String msgId = UUID.randomUUID().toString();
		when(persistence.saveMessage(1L, 101L, msgId, "hello"))
			.thenThrow(new DataAccessResourceFailureException("db down"));

		controller.handleMessage(frame(messageJson(reqId, msgId, "101", "hello"), "application/json", 1L, "s1"));

		verify(publisher, never()).sendToSession(anyString(), anyString(), any());
		verify(publisher, never()).fanoutMessage(any(), any(), any(), any());
		verify(publisher).sendErrorToSession(eq("1"), eq("s1"), eq(reqId), eq(RealtimeErrorCode.TEMPORARY_FAILURE),
				anyString());
	}

	@Test
	void nonMemberCSendingToRoom101ReceivesAccessDeniedAndNoBroadcast() {
		String reqId = UUID.randomUUID().toString();
		String msgId = UUID.randomUUID().toString();
		when(persistence.saveMessage(3L, 101L, msgId, "xen vào")).thenReturn(new SaveResult.AccessDenied());

		controller.handleMessage(frame(messageJson(reqId, msgId, "101", "xen vào"), "application/json", 3L, "s3"));

		verify(publisher, never()).fanoutMessage(any(), any(), any(), any());
		verify(publisher).sendErrorToSession(eq("3"), eq("s3"), eq(reqId), eq(RealtimeErrorCode.ACCESS_DENIED),
				anyString());
	}

	@Test
	void replayReturnsAckWithoutFanoutAndConflictReturnsError() {
		String reqId = UUID.randomUUID().toString();
		String msgId = UUID.randomUUID().toString();
		Instant originalStoredAt = Instant.parse("2026-12-24T00:55:00Z");
		when(persistence.saveMessage(1L, 101L, msgId, "hi"))
			.thenReturn(new SaveResult.Replayed(new Message(msgId, 101L, 1L, "hi", originalStoredAt, 1L)));

		controller.handleMessage(frame(messageJson(reqId, msgId, "101", "hi"), "application/json", 1L, "s1"));

		verify(publisher, never()).fanoutMessage(any(), any(), any(), any());
		ArgumentCaptor<RealtimeEnvelope> ackCaptor = ArgumentCaptor.forClass(RealtimeEnvelope.class);
		verify(publisher).sendToSession(eq("1"), eq("s1"), ackCaptor.capture());
		assertThat(ackCaptor.getValue().requestId()).isEqualTo(reqId);
		assertThat(ackCaptor.getValue().payload()).isEqualTo(Map.of("storedAt", "2026-12-24T00:55:00Z"));

		String conflictReq = UUID.randomUUID().toString();
		when(persistence.saveMessage(1L, 101L, msgId, "khác nội dung")).thenReturn(new SaveResult.Conflict());
		controller.handleMessage(
				frame(messageJson(conflictReq, msgId, "101", "khác nội dung"), "application/json", 1L, "s1"));
		verify(publisher).sendErrorToSession(eq("1"), eq("s1"), eq(conflictReq),
				eq(RealtimeErrorCode.MESSAGE_ID_CONFLICT), anyString());
	}

	@Test
	void nonJsonContentTypeIsRejected() {
		controller.handlePing(frame("{}".getBytes(StandardCharsets.UTF_8), "text/plain", 1L, "s1"));
		verify(publisher).sendErrorToSession(eq("1"), eq("s1"), anyString(), eq(RealtimeErrorCode.INVALID_ENVELOPE),
				anyString());
	}

	@Test
	void validReceiptUpdateBroadcastsReadEventToConversationMembersExcludingSendingSession() {
		String reqId = UUID.randomUUID().toString();
		String msgId = UUID.randomUUID().toString();
		Instant occurredAt = Instant.parse("2026-12-28T07:30:00Z");
		Message msg = new Message(msgId, 101L, 1L, "Chào B", occurredAt.minusSeconds(10), 5L);
		when(persistence.markRead(2L, 101L, msgId))
			.thenReturn(new MarkReadResult.Updated(msg, occurredAt, List.of(1L, 2L)));

		controller.handleReceipt(frame(receiptJson(reqId, msgId, "101", "READ"), "application/json", 2L, "s2"));

		ArgumentCaptor<RealtimeEnvelope> eventCaptor = ArgumentCaptor.forClass(RealtimeEnvelope.class);
		verify(publisher).fanoutMessage(eq(List.of(1L, 2L)), eventCaptor.capture(), eq(101L), eq("s2"));

		RealtimeEnvelope event = eventCaptor.getValue();
		assertThat(event.protocolVersion()).isEqualTo("1.0");
		assertThat(event.type()).isEqualTo("RECEIPT_UPDATE");
		assertThat(event.requestId()).isEqualTo(reqId);
		assertThat(event.messageId()).isEqualTo(msgId);
		assertThat(event.conversationId()).isEqualTo("101");
		assertThat(event.payload()).isEqualTo(Map.of(
				"status", "READ",
				"userId", "2",
				"occurredAt", "2026-12-28T07:30:00Z"));
	}

	@Test
	void unchangedReceiptDoesNotBroadcast() {
		String reqId = UUID.randomUUID().toString();
		String msgId = UUID.randomUUID().toString();
		when(persistence.markRead(2L, 101L, msgId)).thenReturn(new MarkReadResult.Unchanged());

		controller.handleReceipt(frame(receiptJson(reqId, msgId, "101", "READ"), "application/json", 2L, "s2"));

		verify(publisher, never()).fanoutMessage(any(), any(), any(), any());
		verify(publisher, never()).sendErrorToSession(anyString(), anyString(), anyString(), any(), anyString());
	}

	@Test
	void receiptAccessDeniedReturnsErrorWithoutBroadcast() {
		String reqId = UUID.randomUUID().toString();
		String msgId = UUID.randomUUID().toString();
		when(persistence.markRead(3L, 101L, msgId)).thenReturn(new MarkReadResult.AccessDenied());

		controller.handleReceipt(frame(receiptJson(reqId, msgId, "101", "READ"), "application/json", 3L, "s3"));

		verify(publisher, never()).fanoutMessage(any(), any(), any(), any());
		verify(publisher).sendErrorToSession(eq("3"), eq("s3"), eq(reqId), eq(RealtimeErrorCode.ACCESS_DENIED),
				anyString());
	}

	private static byte[] receiptJson(String reqId, String msgId, String conversationId, String status) {
		return """
				{"protocolVersion":"1.0","type":"RECEIPT_UPDATE","requestId":"%s","messageId":"%s","conversationId":"%s","payload":{"status":"%s"}}
				""".formatted(reqId, msgId, conversationId, status).getBytes(StandardCharsets.UTF_8);
	}

	private static byte[] messageJson(String reqId, String msgId, String conversationId, String text) {
		return """
				{"protocolVersion":"1.0","type":"MESSAGE","requestId":"%s","messageId":"%s","conversationId":"%s","payload":{"text":"%s"}}
				""".formatted(reqId, msgId, conversationId, text).getBytes(StandardCharsets.UTF_8);
	}

	private static org.springframework.messaging.Message<byte[]> frame(byte[] body, String contentType, Long userId,
			String sessionId) {
		SimpMessageHeaderAccessor accessor = SimpMessageHeaderAccessor.create(SimpMessageType.MESSAGE);
		accessor.setUser(new StompUserPrincipal(userId, "sid-1", Instant.now().plusSeconds(60)));
		accessor.setSessionId(sessionId);
		accessor.setHeader(MessageHeaders.CONTENT_TYPE, contentType);
		accessor.setLeaveMutable(true);
		return MessageBuilder.createMessage(body, accessor.getMessageHeaders());
	}
}
