-- Cap nhat lai 5 chuoi hash Argon2id moi cho 5 tai khoan mau (khong ghi mat khau ro)
UPDATE users SET password_hash = '$argon2id$v=19$m=65536,t=3,p=4$dXRodGVhbV92NF9zYWx0XzAwMDE$P7xgPXMnBMPy6I7lZT7IgCG2NMwWNpbxs9mTolo38M8' WHERE username = '0000000001';
UPDATE users SET password_hash = '$argon2id$v=19$m=65536,t=3,p=4$dXRodGVhbV92NF9zYWx0XzAwMDI$XV3sKGHsB6xKX/jErV8qzMuqwjqyHdqHWXqbjw0N1x8' WHERE username = '0000000002';
UPDATE users SET password_hash = '$argon2id$v=19$m=65536,t=3,p=4$dXRodGVhbV92NF9zYWx0XzAwMDM$BymZQOd6ztw0zuavQ99zGfnFYHdihMO7nYPdq3S531M' WHERE username = '0000000003';
UPDATE users SET password_hash = '$argon2id$v=19$m=65536,t=3,p=4$dXRodGVhbV92NF9zYWx0X2FkbWlu$wVrP/9QWuaGn+BHNIicwv7wqj8kxUtZoOFk3LUjJUGI' WHERE username = 'admin01';
UPDATE users SET password_hash = '$argon2id$v=19$m=65536,t=3,p=4$dXRodGVhbV92NF9zYWx0XzAwMDU$5DkeDRS3ZYMyEphvbgltHqfD7qysEoVOK+AI4JGGfvw' WHERE username = '0000000005';