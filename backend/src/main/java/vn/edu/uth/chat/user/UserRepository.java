package vn.edu.uth.chat.user;

import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

/** Truy vấn bảng {@code users}. Spring Data tự sinh câu SQL từ tên method. */
public interface UserRepository extends JpaRepository<User, Long> {

	/** MySQL so không phân biệt hoa thường. Cần khớp chính xác thì gọi {@link UserService#findByUsername}. */
	Optional<User> findByUsername(String username);
}
