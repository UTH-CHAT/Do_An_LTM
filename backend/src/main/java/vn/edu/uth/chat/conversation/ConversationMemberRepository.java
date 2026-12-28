package vn.edu.uth.chat.conversation;

import java.time.Instant;
import java.util.Collection;
import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

/** Truy vấn bảng {@code conversation_members}. */
public interface ConversationMemberRepository extends JpaRepository<ConversationMember, ConversationMemberId> {

	boolean existsByConversationIdAndUserId(Long conversationId, Long userId);

	@Query("SELECT m.userId FROM ConversationMember m WHERE m.conversationId = :conversationId ORDER BY m.userId")
	List<Long> findUserIdsByConversationId(@Param("conversationId") Long conversationId);

	@Query("SELECT m.conversationId FROM ConversationMember m WHERE m.userId = :userId ORDER BY m.conversationId")
	List<Long> findConversationIdsByUserId(@Param("userId") Long userId);

	@Query("""
			SELECT m FROM ConversationMember m
			WHERE m.conversationId IN :conversationIds
			ORDER BY m.conversationId, m.userId
			""")
	List<ConversationMember> findByConversationIds(@Param("conversationIds") Collection<Long> conversationIds);

	/**
	 * Chỉ tiến {@code last_read_seq} khi giá trị mới lớn hơn hiện tại, tránh bản tin đọc trùng/cũ làm lùi trạng thái.
	 * Trả về số dòng được cập nhật (1 nếu thực sự tiến lên, 0 nếu đã đọc tới đó rồi).
	 */
	@Modifying(clearAutomatically = true, flushAutomatically = true)
	@Query("""
			UPDATE ConversationMember m
			SET m.lastReadSeq = :lastReadSeq, m.lastReadAt = :lastReadAt
			WHERE m.conversationId = :conversationId
			  AND m.userId = :userId
			  AND m.lastReadSeq < :lastReadSeq
			""")
	int advanceLastReadSeq(@Param("conversationId") Long conversationId, @Param("userId") Long userId,
			@Param("lastReadSeq") Long lastReadSeq, @Param("lastReadAt") Instant lastReadAt);
}
