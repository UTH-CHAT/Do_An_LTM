package vn.edu.uth.chat.attachment;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface AttachmentRepository extends JpaRepository<AttachmentEntity, Long> {

    List<AttachmentEntity> findByConversationIdOrderByCreatedAtDesc(Long conversationId);

    Optional<AttachmentEntity> findByIdAndConversationId(Long id, Long conversationId);
}