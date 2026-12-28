package vn.edu.uth.chat.conversation;

import java.time.Instant;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.IdClass;
import jakarta.persistence.Table;

/** Một dòng trong bảng {@code conversation_members} (xem V1__init_schema.sql). */
@Entity
@Table(name = "conversation_members")
@IdClass(ConversationMemberId.class)
public class ConversationMember {

	@Id
	@Column(name = "conversation_id", nullable = false)
	private Long conversationId;

	@Id
	@Column(name = "user_id", nullable = false)
	private Long userId;

	@Column(name = "joined_at")
	private Instant joinedAt;

	@Column(name = "last_read_seq", nullable = false)
	private Long lastReadSeq = 0L;

	@Column(name = "last_read_at")
	private Instant lastReadAt;

	protected ConversationMember() {
		// JPA cần constructor rỗng.
	}

	public ConversationMember(Long conversationId, Long userId, Instant joinedAt) {
		this.conversationId = conversationId;
		this.userId = userId;
		this.joinedAt = joinedAt;
		this.lastReadSeq = 0L;
	}

	public Long getConversationId() {
		return conversationId;
	}

	public Long getUserId() {
		return userId;
	}

	public Instant getJoinedAt() {
		return joinedAt;
	}

	public Long getLastReadSeq() {
		return lastReadSeq;
	}

	public Instant getLastReadAt() {
		return lastReadAt;
	}
}
