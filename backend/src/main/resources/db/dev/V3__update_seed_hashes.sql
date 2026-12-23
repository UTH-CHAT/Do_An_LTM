-- Cap nhat lai 5 chuoi hash Argon2id moi cho 5 tai khoan mau (khong ghi mat khau ro)
UPDATE users SET password_hash = '$argon2id$v=19$m=65536,t=3,p=4$Yy8jGfD9T3RcWbitYwbeeA$UpU3PzfeaWv1nNu/VZ0Rc2vZVRyr4fJCS1lUUoJ/BtI' WHERE username = '0000000001';
UPDATE users SET password_hash = '$argon2id$v=19$m=65536,t=3,p=4$Y5mHGZQX/qhRjgyEWwPIhQ$nH22he1sDl8C4DkNPXEEcauHswN2jkUi7Xxc6FkU1RM' WHERE username = '0000000002';
UPDATE users SET password_hash = '$argon2id$v=19$m=65536,t=3,p=4$pHx++r5GpfIxrGHARyPbdw$Zd9qjzKEF2u3oSY9+9xV6jVofuexqDBQGf17XSKcLqw' WHERE username = '0000000003';
UPDATE users SET password_hash = '$argon2id$v=19$m=65536,t=3,p=4$btK6Q1Fj0q+wMrw4vvZupA$Ve3X1eIhTBCSOtwkF8ie0rZYVEKR0OOAZHxQgY/OhQo' WHERE username = 'admin01';
UPDATE users SET password_hash = '$argon2id$v=19$m=65536,t=3,p=4$ExjvZ4sFWnEPl156r7Zxbg$m1BeZIsU+j8DVgV8Lg2e3i1NS14PIg0hiA3a3Dj9EzQ' WHERE username = '0000000005';