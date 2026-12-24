package vn.edu.uth.chat.messaging;

import java.nio.charset.StandardCharsets;

import org.springframework.messaging.Message;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.MessageBuilder;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.messaging.StompSubProtocolErrorHandler;

import vn.edu.uth.chat.common.error.ErrorCode;

/**
 * Chuyển lỗi xác thực/phân quyền trên kênh STOMP thành frame {@code ERROR} mang header
 * {@code x-uth-error-code} theo contract. Không bao giờ trả credential hay stack trace.
 */
@Component
class StompErrorHandler extends StompSubProtocolErrorHandler {

	static final String ERROR_CODE_HEADER = "x-uth-error-code";

	private final WebSocketSessionRegistry sessions;

	StompErrorHandler(WebSocketSessionRegistry sessions) {
		this.sessions = sessions;
	}

	@Override
	public Message<byte[]> handleClientMessageProcessingError(Message<byte[]> clientMessage, Throwable ex) {
		StompAuthException authEx = unwrapAuthException(ex);
		if (authEx == null) {
			StompHeaderAccessor accessor = StompHeaderAccessor.create(StompCommand.ERROR);
			accessor.setMessage("Temporary error");
			accessor.setNativeHeader(ERROR_CODE_HEADER, RealtimeErrorCode.TEMPORARY_FAILURE.name());
			accessor.setLeaveMutable(true);
			return MessageBuilder.createMessage(new byte[0], accessor.getMessageHeaders());
		}

		if (authEx.shouldCloseSession() && clientMessage != null) {
			String sessionId = StompHeaderAccessor.wrap(clientMessage).getSessionId();
			if (sessionId != null) {
				sessions.close(sessionId, authEx.getErrorCode());
			}
		}

		StompHeaderAccessor accessor = StompHeaderAccessor.create(StompCommand.ERROR);
		accessor.setMessage(authEx.getMessage());
		accessor.setNativeHeader(ERROR_CODE_HEADER, authEx.getErrorCode());
		accessor.setLeaveMutable(true);
		byte[] body = authEx.getMessage() != null ? authEx.getMessage().getBytes(StandardCharsets.UTF_8) : new byte[0];
		return MessageBuilder.createMessage(body, accessor.getMessageHeaders());
	}

	private static StompAuthException unwrapAuthException(Throwable ex) {
		Throwable current = ex;
		while (current != null) {
			if (current instanceof StompAuthException authEx) {
				return authEx;
			}
			current = current.getCause();
		}
		return null;
	}
}
