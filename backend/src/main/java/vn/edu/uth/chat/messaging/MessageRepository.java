package vn.edu.uth.chat.messaging;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

import org.springframework.data.domain.Limit;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

/** Truy vấn bảng {@code messages}. */
public interface MessageRepository extends JpaRepository<Message, Long> {

	Optional<Message> findByClientMsgId(String clientMsgId);

	/** Các tin của một hội thoại có seq nhỏ hơn {@code beforeSeq}, mới nhất trước. */
	List<Message> findByConversationIdAndSeqLessThanOrderBySeqDesc(Long conversationId, Long beforeSeq, Limit limit);

	/**
	 * Lấy đúng một tin nhắn cuối cùng cho mỗi hội thoại theo thứ tự {@code (createdAt DESC, id DESC)}.
	 * Xử lý an toàn cả khi {@code createdAt} trùng giây hoặc null.
	 */
	@Query("""
			SELECT m FROM Message m
			WHERE m.conversationId IN :conversationIds
			AND NOT EXISTS (
				SELECT 1 FROM Message m2
				WHERE m2.conversationId = m.conversationId
				AND (
					m2.createdAt > m.createdAt
					OR (m2.createdAt = m.createdAt AND m2.id > m.id)
					OR (m.createdAt IS NULL AND m2.createdAt IS NOT NULL)
					OR (m.createdAt IS NULL AND m2.createdAt IS NULL AND m2.id > m.id)
				)
			)
			""")
	List<Message> findLatestByConversationIds(@Param("conversationIds") Collection<Long> conversationIds);

	/**
	 * Đếm số tin chưa đọc theo từng hội thoại cho {@code userId}: chỉ tính tin của người khác có {@code seq > last_read_seq}.
	 */
	@Query("""
			SELECT m.conversationId, COUNT(m)
			FROM Message m, ConversationMember cm
			WHERE cm.conversationId = m.conversationId
			  AND cm.userId = :userId
			  AND m.conversationId IN :conversationIds
			  AND m.senderId <> :userId
			  AND m.seq > cm.lastReadSeq
			GROUP BY m.conversationId
			""")
	List<Object[]> countUnreadByConversationIds(@Param("conversationIds") Collection<Long> conversationIds,
			@Param("userId") Long userId);

	@Query("""
			SELECT COALESCE(MAX(m.seq), 0)
			FROM Message m
			WHERE m.conversationId = :conversationId
			""")
	Optional<Long> findLatestSeq(@Param("conversationId") Long conversationId);

	List<Message> findByConversationIdAndSeqGreaterThanOrderBySeqAsc(
			Long conversationId,
			Long afterSeq,
			Limit limit);
}