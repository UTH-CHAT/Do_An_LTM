package vn.edu.uth.chat.conversation;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

/** Truy vấn bảng {@code conversations}. */
public interface ConversationRepository extends JpaRepository<Conversation, Long> {

	// Cột last_seq cố ý không khai báo trong entity Conversation, để lưu entity không bao giờ ghi đè bộ đếm.

	/** Tăng bộ đếm seq. MySQL khóa dòng hội thoại này tới khi transaction kết thúc. */
	@Modifying
	@Query(value = "UPDATE conversations SET last_seq = last_seq + 1 WHERE id = :id", nativeQuery = true)
	int incrementLastSeq(@Param("id") Long id);

	@Query(value = "SELECT last_seq FROM conversations WHERE id = :id", nativeQuery = true)
	long findLastSeq(@Param("id") Long id);
}
