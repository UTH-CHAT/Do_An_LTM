package vn.edu.uth.chat.messaging;

import java.time.Instant;

/** Một tin nhắn trong lịch sử (khớp schema {@code ConversationMessage}). Mọi id và {@code seq} là chuỗi thập phân. */
public record ConversationMessage(
		String messageId,
		String conversationId,
		String senderId,
		String seq,
		String text,
		String sentAt) {

	static ConversationMessage from(Message message) {
		// Cột created_at cho phép NULL nhưng contract bắt buộc sentAt. Backend luôn ghi giá trị, nên NULL chỉ có khi
		// sửa DB bằng tay: trả mốc 1970 để một dòng hỏng không làm cả phòng lỗi 500.
		Instant sentAt = message.getCreatedAt() != null ? message.getCreatedAt() : Instant.EPOCH;
		return new ConversationMessage(message.getClientMsgId(), message.getConversationId().toString(),
				message.getSenderId().toString(), message.getSeq().toString(), message.getContent(),
				RealtimeEnvelope.formatUtc(sentAt));
	}
}
