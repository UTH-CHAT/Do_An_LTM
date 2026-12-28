package vn.edu.uth.chat.conversation;

import vn.edu.uth.chat.user.User;

/** Thông tin tóm tắt một thành viên trong phòng chat (khớp schema {@code ConversationMemberSummary}). */
public record ConversationMemberSummary(String id, String identifier, String displayName, String lastReadSeq) {

	public static ConversationMemberSummary from(User user, Long lastReadSeq) {
		long safeSeq = lastReadSeq != null ? lastReadSeq : 0L;
		return new ConversationMemberSummary(user.getId().toString(), user.getUsername(), resolveDisplayName(user),
				Long.toString(safeSeq));
	}

	static String resolveDisplayName(User user) {
		String name = user.getDisplayName();
		return name == null || name.isBlank() ? user.getUsername() : name;
	}
}
