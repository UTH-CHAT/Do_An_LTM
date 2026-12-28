-- Trạng thái đã đọc theo từng thành viên trong hội thoại (W3-BE-06).
-- Dùng last_read_seq kết hợp messages.seq (V6) để tính số tin chưa đọc và phát RECEIPT_UPDATE.
-- Lưu ý: Xác nhận số V7 với PM trước khi merge để tránh trùng số migration.

ALTER TABLE conversation_members
    ADD COLUMN last_read_seq BIGINT NOT NULL DEFAULT 0,
    ADD COLUMN last_read_at TIMESTAMP NULL;

-- Tin nhắn đã có trước khi chạy migration được tính là đã đọc, tránh hiện hàng loạt tin chưa đọc.
UPDATE conversation_members cm
JOIN conversations c ON c.id = cm.conversation_id
SET cm.last_read_seq = c.last_seq;
