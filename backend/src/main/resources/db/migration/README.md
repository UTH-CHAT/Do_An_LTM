# Flyway migration

Đặt file SQL tạo/sửa bảng ở thư mục này. Flyway tự chạy khi backend khởi động.

- Tên file: `V<số>__<mô_tả>.sql`, ví dụ `V1__create_users.sql`. Số tăng dần, hai dấu gạch dưới.
- **Không sửa file đã merge vào `dev/backend`.** Muốn đổi bảng thì thêm file mới (`V2__...`).
- Hai người cùng thêm migration thì báo nhau trước để không trùng số.
- Tên bảng/cột theo ERD nhóm đã chốt. Bảng dùng `utf8mb4` để lưu được tiếng Việt và emoji.
- Hibernate chạy `ddl-auto=validate`: entity phải khớp đúng bảng do migration tạo, nếu không backend không khởi động.
