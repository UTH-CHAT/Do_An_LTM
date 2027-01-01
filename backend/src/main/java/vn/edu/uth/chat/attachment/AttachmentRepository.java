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
     * Bảng attachments chưa nối với messages nên nhận biết qua nội dung tin. Truy vấn con quét tin của các phòng đó đúng
     * một lần, lấy id trong thẻ đính kèm đứng đầu tin và giữ seq nhỏ nhất theo (phòng, người gửi, id). Sau đó mới nối với
     * tệp cùng phòng, cùng người tải lên. Seq không trùng trong một phòng nên mỗi tệp ra đúng một dòng.
     * <p>
     * Id trong thẻ do người dùng gõ được nên phải khớp trọn mẫu: chỉ chữ số, không có 0 ở đầu, liền sau là {@code |}.
     * Tối đa 19 chữ số: số 19 chữ số vượt BIGINT bị ép thành số âm, không trùng id nào. LIKE đứng trước để loại nhanh tin
     * thường; cả hai phép so đều phân biệt hoa thường.
     *
     * @param conversationId {@code null} để lấy mọi phòng
     */
    @Query("""
            SELECT new vn.edu.uth.chat.attachment.SentAttachment(
                a.id, a.originalFilename, a.contentType, a.sizeBytes, a.kind,
                a.conversationId, a.uploaderId, u.displayName, m.clientMsgId, a.createdAt)
            FROM (
                SELECT tagged.conversationId AS conversationId, tagged.senderId AS senderId,
                    CAST(function('substring_index',
                        substring(tagged.content, locate('|id=', tagged.content) + 4), '|', 1) AS Long) AS attachmentId,
                    MIN(tagged.seq) AS seq
                FROM ConversationMember cm
                JOIN Message tagged ON tagged.conversationId = cm.conversationId
                WHERE cm.userId = :userId
                  AND (:conversationId IS NULL OR cm.conversationId = :conversationId)
                  AND collate(tagged.content as utf8mb4_bin) LIKE '[uth-attachment:%'
                  AND function('regexp_like', tagged.content,
                        '^[\\[]uth-attachment:(image|file)[|]id=[1-9][0-9]{0,18}[|]', 'c') = true
                GROUP BY 1, 2, 3
            ) sent
            JOIN AttachmentEntity a ON a.id = sent.attachmentId
                AND a.conversationId = sent.conversationId AND a.uploaderId = sent.senderId
            JOIN User u ON u.id = a.uploaderId
            JOIN Message m ON m.conversationId = sent.conversationId AND m.seq = sent.seq
            WHERE a.id < :beforeId
            ORDER BY a.id DESC
            """)
    List<SentAttachment> findSentForMember(@Param("userId") Long userId,
            @Param("conversationId") Long conversationId, @Param("beforeId") Long beforeId, Limit limit);
}
