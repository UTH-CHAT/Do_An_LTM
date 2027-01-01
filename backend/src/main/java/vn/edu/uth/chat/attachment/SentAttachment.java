package vn.edu.uth.chat.attachment;

import java.time.Instant;

/** Kết quả truy vấn một tệp đã gửi, kèm tên người gửi và tin nhắn gốc. Cố ý không lấy {@code storageKey}. */
public record SentAttachment(
        Long id,
        String fileName,
        String contentType,
        Long size,
        AttachmentKind kind,
        Long conversationId,
        Long uploaderId,
        String uploaderName,
        String messageId,
        Instant createdAt
) {}
