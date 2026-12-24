package vn.edu.uth.chat.auth;

import java.time.Instant;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

/** Truy vấn bảng {@code auth_sessions}. */
interface AuthSessionRepository extends JpaRepository<AuthSession, String> {

	Optional<AuthSession> findByRefreshTokenHash(String refreshTokenHash);

	/** Một câu UPDATE duy nhất, nên hai request logout cùng lúc vẫn an toàn và giữ thời điểm thu hồi đầu tiên. */
	@Modifying
	@Query("update AuthSession s set s.revokedAt = :now where s.id = :id and s.revokedAt is null")
	void revokeById(@Param("id") String id, @Param("now") Instant now);

	/**
	 * Đổi hash cũ sang hash mới, chỉ khi phiên còn dùng được. Hai request cùng token cũ gửi cùng lúc thì MySQL
	 * cho chạy lần lượt: request sau không còn thấy hash cũ nên đổi 0 dòng.
	 * @return số dòng bị đổi, 0 hoặc 1
	 */
	@Modifying
	@Query("update AuthSession s set s.refreshTokenHash = :newHash "
			+ "where s.refreshTokenHash = :oldHash and s.revokedAt is null and s.expiresAt > :now")
	int rotate(@Param("oldHash") String oldHash, @Param("newHash") String newHash, @Param("now") Instant now);
}
