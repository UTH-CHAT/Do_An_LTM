package vn.edu.uth.chat.messaging;

import java.time.Instant;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/** Một dòng trong bảng {@code messages} (xem V1__init_schema.sql và V6__add_message_seq.sql). */
@Entity
@Table(name = "messages")
public class Message {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	/** UUID do client sinh một lần ({@code messageId} trên wire), UNIQUE để chống trùng. */
	@Column(name = "client_msg_id", nullable = false, unique = true, length = 100)
	private String clientMsgId;

	@Column(name = "conversation_id", nullable = false)
	private Long conversationId;

	@Column(name = "sender_id", nullable = false)
	private Long senderId;

	@Column(nullable = false, columnDefinition = "TEXT")
	private String content;

	@Column(name = "created_at")
	private Instant createdAt;

	/** Số thứ tự trong hội thoại, do {@code ConversationService.allocateNextSeq} cấp. */
	@Column(nullable = false, updatable = false)
	private Long seq;

	protected Message() {
		// JPA cần constructor rỗng.
	}

	public Message(String clientMsgId, Long conversationId, Long senderId, String content, Instant createdAt,
			Long seq) {
		this.clientMsgId = clientMsgId;
		this.conversationId = conversationId;
		this.senderId = senderId;
		this.content = content;
		this.createdAt = createdAt;
		this.seq = seq;
	}

	public Long getId() {
		return id;
	}

	public String getClientMsgId() {
		return clientMsgId;
	}

	public Long getConversationId() {
		return conversationId;
	}

	public Long getSenderId() {
		return senderId;
	}

	public String getContent() {
		return content;
	}

	public Instant getCreatedAt() {
		return createdAt;
	}

	public Long getSeq() {
		return seq;
	}
}
