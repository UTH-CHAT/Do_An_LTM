package vn.edu.uth.chat.attachment;

import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Limit;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface AttachmentRepository extends JpaRepository<AttachmentEntity, Long> {

    List<AttachmentEntity> findByConversationIdOrderByCreatedAtDesc(Long conversationId);

    Optional<AttachmentEntity> findByIdAndConversationId(Long id, Long conversationId);

    /**
     * Tệp đã gửi thành tin nhắn, trong các phòng mà {@code userId} đang là thành viên, id giảm dần.
     * <p>
     * Bảng attachments chưa nối với messages nên nhận biết qua nội dung tin: cùng phòng, người gửi là người tải lên và
     * bắt đầu bằng thẻ đính kèm của đúng id đó (có dấu {@code |} ngay sau id nên 1 không khớp 12).
     * So sánh bằng utf8mb4_bin vì collation của bảng khác collation mặc định của kết nối.
     * Chỉ nối với tin có seq nhỏ nhất, và seq không trùng trong một phòng, nên mỗi tệp ra đúng một dòng.
     *
     * @param conversationId {@code null} để lấy mọi phòng
     */
    @Query("""
            SELECT new vn.edu.uth.chat.attachment.SentAttachment(
                a.id, a.originalFilename, a.contentType, a.sizeBytes, a.kind,
                a.conversationId, a.uploaderId, u.displayName, m.clientMsgId, a.createdAt)
            FROM AttachmentEntity a, ConversationMember cm, User u, Message m
            WHERE cm.conversationId = a.conversationId
              AND cm.userId = :userId
              AND u.id = a.uploaderId
              AND (:conversationId IS NULL OR a.conversationId = :conversationId)
              AND a.id < :beforeId
              AND m.conversationId = a.conversationId
              AND m.seq = (
                SELECT MIN(sent.seq) FROM Message sent
                WHERE sent.conversationId = a.conversationId
                  AND sent.senderId = a.uploaderId
                  AND (collate(sent.content as utf8mb4_bin) LIKE CONCAT('[uth-attachment:image|id=', CAST(a.id AS string), '|%')
                    OR collate(sent.content as utf8mb4_bin) LIKE CONCAT('[uth-attachment:file|id=', CAST(a.id AS string), '|%'))
              )
            ORDER BY a.id DESC
            """)
    List<SentAttachment> findSentForMember(@Param("userId") Long userId,
            @Param("conversationId") Long conversationId, @Param("beforeId") Long beforeId, Limit limit);
}
