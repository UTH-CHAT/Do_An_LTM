package vn.edu.uth.chat.friend;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import jakarta.persistence.LockModeType;

public interface FriendRequestRepository extends JpaRepository<FriendRequest, Long> {

	@Lock(LockModeType.PESSIMISTIC_WRITE)
	@Query("SELECT r FROM FriendRequest r WHERE r.id = :id")
	Optional<FriendRequest> findByIdForUpdate(@Param("id") Long id);

	@Query("""
			SELECT r FROM FriendRequest r
			WHERE r.status = :status
			  AND ((r.senderId = :a AND r.receiverId = :b) OR (r.senderId = :b AND r.receiverId = :a))
			""")
	Optional<FriendRequest> findByPairAndStatus(@Param("a") Long a, @Param("b") Long b,
			@Param("status") FriendRequestStatus status);

	List<FriendRequest> findByReceiverIdAndStatusOrderByCreatedAtDescIdDesc(Long receiverId,
			FriendRequestStatus status);

	List<FriendRequest> findBySenderIdAndStatusOrderByCreatedAtDescIdDesc(Long senderId, FriendRequestStatus status);

	@Query("""
			SELECT r FROM FriendRequest r
			WHERE r.status = :status
			  AND (r.senderId = :userId OR r.receiverId = :userId)
			ORDER BY r.createdAt DESC, r.id DESC
			""")
	List<FriendRequest> findAllForUserByStatus(@Param("userId") Long userId,
			@Param("status") FriendRequestStatus status);
}
