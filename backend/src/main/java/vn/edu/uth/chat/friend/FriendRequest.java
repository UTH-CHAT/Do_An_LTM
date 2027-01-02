package vn.edu.uth.chat.friend;

import java.time.Instant;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/** Một dòng trong bảng {@code friend_requests} (xem V10__create_friend_tables.sql). */
@Entity
@Table(name = "friend_requests")
public class FriendRequest {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@Column(name = "sender_id", nullable = false)
	private Long senderId;

	@Column(name = "receiver_id", nullable = false)
	private Long receiverId;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false, length = 20)
	private FriendRequestStatus status;

	@Column(name = "created_at", nullable = false)
	private Instant createdAt;

	@Column(name = "updated_at", nullable = false)
	private Instant updatedAt;

	protected FriendRequest() {
		// JPA cần constructor rỗng.
	}

	public FriendRequest(Long senderId, Long receiverId, FriendRequestStatus status, Instant now) {
		this.senderId = senderId;
		this.receiverId = receiverId;
		this.status = status;
		this.createdAt = now;
		this.updatedAt = now;
	}

	public Long getId() {
		return id;
	}

	public Long getSenderId() {
		return senderId;
	}

	public Long getReceiverId() {
		return receiverId;
	}

	public FriendRequestStatus getStatus() {
		return status;
	}

	public Instant getCreatedAt() {
		return createdAt;
	}

	public Instant getUpdatedAt() {
		return updatedAt;
	}

	public void transitionTo(FriendRequestStatus newStatus, Instant now) {
		this.status = newStatus;
		this.updatedAt = now;
	}
}
