package vn.edu.uth.chat.auth;

import java.time.Instant;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

/** Truy vấn bảng {@code auth_sessions}. */
interface AuthSessionRepository extends JpaRepository<AuthSession, String> {

	/** Một câu UPDATE duy nhất, nên hai request logout cùng lúc vẫn an toàn và giữ thời điểm thu hồi đầu tiên. */
	@Modifying
	@Query("update AuthSession s set s.revokedAt = :now where s.refreshTokenHash = :hash and s.revokedAt is null")
	void revokeByHash(@Param("hash") String hash, @Param("now") Instant now);
}
