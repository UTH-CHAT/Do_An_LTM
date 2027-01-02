package vn.edu.uth.chat.friend;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface FriendshipRepository extends JpaRepository<Friendship, FriendshipId> {

	@Query("SELECT f FROM Friendship f WHERE f.userOneId = :userId OR f.userTwoId = :userId")
	List<Friendship> findAllForUser(@Param("userId") Long userId);
}
