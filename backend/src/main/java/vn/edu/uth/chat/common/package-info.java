/**
 * Phần dùng chung cho mọi module: định dạng lỗi {@code ApiError}, xử lý lỗi toàn cục,
 * gắn {@code requestId} cho mỗi request, cấu hình Security/CORS và PasswordEncoder Argon2id.
 * <p>
 * Sửa trong package này ảnh hưởng tất cả module: báo nhóm trước khi sửa.
 */
package vn.edu.uth.chat.common;
