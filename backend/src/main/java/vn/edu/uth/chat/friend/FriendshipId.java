package vn.edu.uth.chat.friend;

import java.io.Serializable;
import java.util.Objects;

/** Khóa chính ghép chuẩn hóa của bảng {@code friendships}, luôn thỏa {@code userOneId < userTwoId}. */
public class FriendshipId implements Serializable {

	private Long userOneId;

	private Long userTwoId;

	protected FriendshipId() {
	}

	public FriendshipId(Long firstId, Long secondId) {
		if (firstId < secondId) {
			this.userOneId = firstId;
			this.userTwoId = secondId;
		}
		else {
			this.userOneId = secondId;
			this.userTwoId = firstId;
		}
	}

	public Long getUserOneId() {
		return userOneId;
	}

	public Long getUserTwoId() {
		return userTwoId;
	}

	@Override
	public boolean equals(Object o) {
		if (this == o) {
			return true;
		}
		if (!(o instanceof FriendshipId that)) {
			return false;
		}
		return Objects.equals(userOneId, that.userOneId) && Objects.equals(userTwoId, that.userTwoId);
	}

	@Override
	public int hashCode() {
		return Objects.hash(userOneId, userTwoId);
	}
}
