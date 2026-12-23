package vn.edu.uth.chat.user;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/** Một dòng trong bảng {@code users} (xem V1__init_schema.sql). Hiện chỉ đọc, chưa có API sửa tài khoản. */
@Entity
@Table(name = "users")
public class User {

	private static final String ACTIVE = "ACTIVE";

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	/** MSSV hoặc tên đăng nhập. Luôn là chuỗi để giữ số 0 đầu. */
	@Column(nullable = false, unique = true, length = 50)
	private String username;

	@Column(name = "password_hash", nullable = false)
	private String passwordHash;

	@Column(name = "display_name", nullable = false, length = 100)
	private String displayName;

	@Column(nullable = false, length = 30)
	private String role;

	@Column(nullable = false, length = 20)
	private String status;

	protected User() {
		// JPA cần constructor rỗng.
	}

	public User(String username, String passwordHash, String displayName, String role, String status) {
		this.username = username;
		this.passwordHash = passwordHash;
		this.displayName = displayName;
		this.role = role;
		this.status = status;
	}

	public Long getId() {
		return id;
	}

	public String getUsername() {
		return username;
	}

	public String getPasswordHash() {
		return passwordHash;
	}

	public String getDisplayName() {
		return displayName;
	}

	public String getRole() {
		return role;
	}

	/** Chỉ ACTIVE mới được dùng hệ thống. Mọi trạng thái khác (LOCKED, ...) đều bị từ chối. */
	public boolean isActive() {
		return ACTIVE.equals(status);
	}
}
