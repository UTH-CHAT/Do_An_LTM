package vn.edu.uth.chat.conversation;

/** Tin nhắn cuối cùng của phòng chat (khớp schema {@code ConversationLastMessage}). */
public record ConversationLastMessage(
		String messageId,
		String senderId,
		String senderDisplayName,
		String text,
		String sentAt) {
}
