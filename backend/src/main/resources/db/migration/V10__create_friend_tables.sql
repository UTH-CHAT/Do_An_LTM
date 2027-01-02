-- Bảng lời mời kết bạn (friend_requests) và quan hệ bạn bè (friendships) cho W4-BE-01/W4-BE-02.
CREATE TABLE IF NOT EXISTS friend_requests (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    sender_id BIGINT NOT NULL,
    receiver_id BIGINT NOT NULL,
    status VARCHAR(20) NOT NULL, -- PENDING | ACCEPTED | REJECTED | CANCELLED
    -- Cột sinh tự động để đảm bảo tối đa 1 lời mời PENDING giữa một cặp người dùng theo cả 2 chiều.
    -- NULL cho các trạng thái kết thúc (ACCEPTED/REJECTED/CANCELLED) để có thể gửi lại sau khi từ chối/hủy.
    active_pair_key VARCHAR(64) GENERATED ALWAYS AS (
        CASE
            WHEN status = 'PENDING' THEN CONCAT(LEAST(sender_id, receiver_id), ':', GREATEST(sender_id, receiver_id))
            ELSE NULL
        END
    ) STORED,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_friend_requests_active_pair (active_pair_key),
    INDEX idx_friend_requests_receiver_status (receiver_id, status, created_at),
    INDEX idx_friend_requests_sender_status (sender_id, status, created_at),
    CONSTRAINT fk_fr_sender FOREIGN KEY (sender_id) REFERENCES users(id),
    CONSTRAINT fk_fr_receiver FOREIGN KEY (receiver_id) REFERENCES users(id),
    CONSTRAINT chk_fr_not_self CHECK (sender_id <> receiver_id),
    CONSTRAINT chk_fr_status CHECK (status IN ('PENDING', 'ACCEPTED', 'REJECTED', 'CANCELLED'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS friendships (
    user_one_id BIGINT NOT NULL,
    user_two_id BIGINT NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_one_id, user_two_id),
    INDEX idx_friendships_user_two (user_two_id),
    CONSTRAINT fk_fs_user_one FOREIGN KEY (user_one_id) REFERENCES users(id),
    CONSTRAINT fk_fs_user_two FOREIGN KEY (user_two_id) REFERENCES users(id),
    CONSTRAINT chk_fs_order CHECK (user_one_id < user_two_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
