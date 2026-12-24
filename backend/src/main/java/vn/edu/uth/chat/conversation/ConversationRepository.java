package vn.edu.uth.chat.conversation;

import org.springframework.data.jpa.repository.JpaRepository;

/** Truy vấn bảng {@code conversations}. */
public interface ConversationRepository extends JpaRepository<Conversation, Long> {
}
