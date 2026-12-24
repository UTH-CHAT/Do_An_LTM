package vn.edu.uth.chat.messaging;

import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

/** Truy vấn bảng {@code messages}. */
public interface MessageRepository extends JpaRepository<Message, Long> {

	Optional<Message> findByClientMsgId(String clientMsgId);
}
