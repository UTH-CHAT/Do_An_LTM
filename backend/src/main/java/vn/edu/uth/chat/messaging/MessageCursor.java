package vn.edu.uth.chat.messaging;

/**
 * Nội dung một cursor. Client chỉ thấy chuỗi đã ký do {@link MessageCursorCodec} tạo.
 *
 * @param direction      hướng đọc, cursor của hướng này không dùng được cho hướng kia
 * @param userId         người được cấp cursor
 * @param conversationId hội thoại của cursor
 * @param position       {@code HISTORY}: đọc tin có seq nhỏ hơn số này. {@code SYNC}: đọc tin có seq lớn hơn số này
 * @param snapshotSeq    seq lớn nhất của snapshot khi bắt đầu đọc, 0 nếu phòng chưa có tin
 */
record MessageCursor(Direction direction, long userId, long conversationId, long position, long snapshotSeq) {

	enum Direction {
		/** Lùi về tin cũ hơn: {@code beforeCursor} của API lịch sử. */
		HISTORY,
		/** Tiến tới tin mới hơn: {@code resumeCursor}, dành cho API {@code /messages/sync} (W3-BE-04). */
		SYNC
	}
}
