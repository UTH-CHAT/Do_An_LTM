package vn.edu.uth.chat.friend;

import java.time.Instant;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.IdClass;
import jakarta.persistence.Table;

/** Một dòng trong bảng {@code friendships} (xem V10__create_friend_tables.sql). Luôn lưu userOneId < userTwoId. */
@Entity
@Table(name = "friendships")
@IdClass(FriendshipId.class)
public class Friendship {

	@Id
	@Column(name = "user_one_id", nullable = false)
	private Long userOneId;

	@Id
	@Column(name = "user_two_id", nullable = false)
	private Long userTwoId;

	@Column(name = "created_at", nullable = false)
	private Instant createdAt;

	protected Friendship() {
		// JPA cần constructor rỗng.
	}

	public Friendship(Long firstUserId, Long secondUserId, Instant createdAt) {
		if (firstUserId.equals(secondUserId)) {
			throw new IllegalArgumentException("Cannot create friendship with self");
		}
		if (firstUserId < secondUserId) {
			this.userOneId = firstUserId;
			this.userTwoId = secondUserId;
		}
		else {
			this.userOneId = secondUserId;
			this.userTwoId = firstUserId;
		}
		this.createdAt = createdAt;
	}

	public Long getUserOneId() {
		return userOneId;
	}

	public Long getUserTwoId() {
		return userTwoId;
	}

	public Instant getCreatedAt() {
		return createdAt;
	}

	public Long otherUserId(Long currentUserId) {
		return userOneId.equals(currentUserId) ? userTwoId : userOneId;
	}
}
