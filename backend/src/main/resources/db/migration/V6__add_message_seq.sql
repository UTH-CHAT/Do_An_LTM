-- Số thứ tự tin nhắn (seq) theo từng hội thoại, dùng cho API lịch sử (W3-BE-02) và bù tin (W3-BE-04).
-- Tắt mọi backend bản cũ trước khi chạy: bản cũ không ghi seq, nên sẽ làm bước 5 lỗi hoặc không gửi được tin nữa.
-- MySQL không rollback được lệnh ALTER TABLE: nếu file này lỗi giữa chừng thì phải sửa DB bằng tay.

-- 1. Bộ đếm: seq lớn nhất đã cấp của mỗi hội thoại. Chỉ ConversationService.allocateNextSeq được tăng cột này.
ALTER TABLE conversations ADD COLUMN last_seq BIGINT NOT NULL DEFAULT 0;

-- 2. Thêm seq, tạm cho phép NULL để điền cho tin cũ.
ALTER TABLE messages ADD COLUMN seq BIGINT NULL;

-- 3. Tin cũ đánh số 1, 2, 3... trong từng hội thoại. Thứ tự (created_at, id) khớp với cách chọn "tin cuối" của danh sách phòng.
UPDATE messages m
JOIN (
    SELECT id, ROW_NUMBER() OVER (PARTITION BY conversation_id ORDER BY created_at, id) AS rn
    FROM messages
) numbered ON numbered.id = m.id
SET m.seq = numbered.rn;

-- 4. Bộ đếm bắt đầu từ seq lớn nhất của tin cũ.
UPDATE conversations c
JOIN (
    SELECT conversation_id, MAX(seq) AS max_seq
    FROM messages
    GROUP BY conversation_id
) latest ON latest.conversation_id = c.id
SET c.last_seq = latest.max_seq;

-- 5. Từ đây tin nào cũng phải có seq và không trùng trong hội thoại. Index này cũng phục vụ phân trang.
ALTER TABLE messages
    MODIFY COLUMN seq BIGINT NOT NULL,
    ADD CONSTRAINT uk_messages_conversation_seq UNIQUE (conversation_id, seq);
