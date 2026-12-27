package vn.edu.uth.chat.messaging;

import java.util.List;

import com.fasterxml.jackson.annotation.JsonInclude;

/**
 * Một trang tin nhắn (khớp schema {@code ConversationMessagePage}).
 *
 * @param items        tin nhắn, {@code seq} tăng dần
 * @param nextCursor   cursor của trang kế tiếp, luôn ghi ra JSON và là {@code null} khi hết
 * @param resumeCursor mốc để bù tin về sau, bỏ hẳn khỏi JSON khi không có
 */
public record ConversationMessagePage(
		List<ConversationMessage> items,
		@JsonInclude(JsonInclude.Include.ALWAYS) String nextCursor,
		@JsonInclude(JsonInclude.Include.NON_NULL) String resumeCursor) {
}
