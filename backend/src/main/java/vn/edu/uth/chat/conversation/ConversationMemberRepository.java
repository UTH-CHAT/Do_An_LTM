package vn.edu.uth.chat.conversation;

import java.util.Collection;
import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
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
}
