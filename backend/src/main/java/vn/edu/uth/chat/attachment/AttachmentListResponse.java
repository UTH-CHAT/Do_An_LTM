package vn.edu.uth.chat.attachment;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.util.List;

/**
 * Một trang tệp đã gửi, mới nhất trước.
 *
 * @param nextBeforeId gửi lại vào {@code beforeId} để lấy trang cũ hơn, {@code null} (vẫn có trong JSON) khi đã hết
 */
public record AttachmentListResponse(
        List<Item> items,
        @JsonInclude(JsonInclude.Include.ALWAYS) String nextBeforeId
) {

    /** Mọi id là chuỗi. {@code messageId} là id của tin đầu tiên chứa tệp, cùng loại với API lịch sử. */
    public record Item(
            String id,
            String fileName,
            String contentType,
            long size,
            AttachmentKind kind,
            String conversationId,
            String uploaderId,
            String uploaderName,
            String messageId,
            String createdAt
    ) {
        static Item from(SentAttachment row) {
            return new Item(
                    row.id().toString(),
                    row.fileName(),
                    row.contentType(),
                    row.size(),
                    row.kind(),
                    row.conversationId().toString(),
                    row.uploaderId().toString(),
                    row.uploaderName(),
                    row.messageId(),
                    row.createdAt().toString()
            );
        }
    }
}
