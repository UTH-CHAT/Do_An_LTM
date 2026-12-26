package vn.edu.uth.chat.conversation;

import java.util.List;

/** Phản hồi của {@code GET /api/v1/conversations} (khớp schema {@code ConversationListResponse}). */
public record ConversationListResponse(List<ConversationSummary> items) {
}
