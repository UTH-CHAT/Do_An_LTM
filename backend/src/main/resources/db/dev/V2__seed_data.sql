-- 5 tài khoản mẫu A, B, C, D, E (không ghi mật khẩu rõ vào file này!)
INSERT IGNORE INTO users (username, password_hash, display_name, role, status) VALUES
('0000000001', '$argon2id$v=19$m=65536,t=3,p=4$Yy8jGfD9T3RcWbitYwbeeA$UpU3PzfeaWv1nNu/VZ0Rc2vZVRyr4fJCS1lUUoJ/BtI', 'Sinh viên A', 'STUDENT', 'ACTIVE'),
('0000000002', '$argon2id$v=19$m=65536,t=3,p=4$Y5mHGZQX/qhRjgyEWwPIhQ$nH22he1sDl8C4DkNPXEEcauHswN2jkUi7Xxc6FkU1RM', 'Sinh viên B', 'STUDENT', 'ACTIVE'),
('0000000003', '$argon2id$v=19$m=65536,t=3,p=4$pHx++r5GpfIxrGHARyPbdw$Zd9qjzKEF2u3oSY9+9xV6jVofuexqDBQGf17XSKcLqw', 'Sinh viên C', 'STUDENT', 'ACTIVE'),
('admin01',    '$argon2id$v=19$m=65536,t=3,p=4$btK6Q1Fj0q+wMrw4vvZupA$Ve3X1eIhTBCSOtwkF8ie0rZYVEKR0OOAZHxQgY/OhQo', 'Quản trị viên D', 'ADMIN', 'ACTIVE'),
('0000000005', '$argon2id$v=19$m=65536,t=3,p=4$ExjvZ4sFWnEPl156r7Zxbg$m1BeZIsU+j8DVgV8Lg2e3i1NS14PIg0hiA3a3Dj9EzQ', 'Sinh viên E (Bị khóa)', 'STUDENT', 'LOCKED');

-- 2 hội thoại mẫu: 101 (1-1 giữa A và B), 103 (nhóm A, B, C)
INSERT IGNORE INTO conversations (id, name, type) VALUES
(101, 'Phòng 101 (A-B)', 'DIRECT'),
(103, 'Nhóm 103 (A-B-C)', 'GROUP');

-- Phòng 101: chỉ A và B
INSERT IGNORE INTO conversation_members (conversation_id, user_id)
SELECT 101, id FROM users WHERE username IN ('0000000001', '0000000002');

-- Phòng 103: gồm A, B, C
INSERT IGNORE INTO conversation_members (conversation_id, user_id)
SELECT 103, id FROM users WHERE username IN ('0000000001', '0000000002', '0000000003');