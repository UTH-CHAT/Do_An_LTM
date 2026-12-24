-- Bảng phiên đăng nhập (auth_sessions). Mỗi lần login thành công tạo một dòng.
CREATE TABLE auth_sessions (
    id VARCHAR(36) PRIMARY KEY,                -- sid (UUID), nằm trong claim "sid" của access token
    user_id BIGINT NOT NULL,
    refresh_token_hash VARCHAR(64) NOT NULL UNIQUE, -- SHA-256 dạng hex, không lưu token thật
    remember_me BOOLEAN NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at TIMESTAMP NOT NULL,
    revoked_at TIMESTAMP NULL,                 -- NULL: chưa đăng xuất
    CONSTRAINT fk_session_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
