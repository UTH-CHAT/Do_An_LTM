package vn.edu.uth.chat.conversation;

import java.util.List;

import com.fasterxml.jackson.annotation.JsonInclude;

/**
 * Một mục trong danh sách phòng chat (khớp schema {@code ConversationSummary}).
 * Luôn ghi rõ {@code name: null} và {@code lastMessage: null} kể cả khi cấu hình Jackson mặc định bỏ trường null.
 */
@JsonInclude(JsonInclude.Include.ALWAYS)
public record ConversationSummary(
		String id,
		String name,
		String type,
		List<ConversationMemberSummary> members,
		ConversationLastMessage lastMessage,
		long unreadCount) {
}
