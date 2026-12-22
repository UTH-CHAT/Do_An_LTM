package vn.edu.uth.chat.common.config;

import java.util.List;

import org.springframework.beans.factory.InitializingBean;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Cấu hình bảo mật, đọc từ application.yml và biến môi trường (xem backend/.env.example).
 *
 * @param jwtSecret          khóa ký JWT, lấy từ biến môi trường {@code JWT_SECRET}. Bắt buộc, tối thiểu 32 ký tự.
 *                           Thiếu thì ứng dụng không khởi động. Module auth dùng khóa này khi cấp JWT.
 * @param corsAllowedOrigins các origin được gọi API từ trình duyệt. Mặc định rỗng; profile dev mở localhost.
 * @param publicApiDocs      mở Swagger UI và /v3/api-docs không cần đăng nhập. Chỉ bật ở profile dev.
 */
@ConfigurationProperties(prefix = "app.security")
public record AppSecurityProperties(String jwtSecret, List<String> corsAllowedOrigins, boolean publicApiDocs)
		implements InitializingBean {

	static final int MIN_JWT_SECRET_LENGTH = 32;

	public AppSecurityProperties {
		corsAllowedOrigins = corsAllowedOrigins == null ? List.of() : List.copyOf(corsAllowedOrigins);
	}

	/**
	 * Kiểm khóa sau khi bind. Không dùng {@code @Validated}: khi validation lỗi, Spring Boot in nguyên
	 * giá trị thuộc tính ra log, tức là lộ khóa bí mật.
	 */
	@Override
	public void afterPropertiesSet() {
		if (jwtSecret == null || jwtSecret.isBlank()) {
			throw new IllegalStateException(
					"Thiếu JWT_SECRET. Đặt biến môi trường JWT_SECRET hoặc thêm vào backend/.env (xem .env.example).");
		}
		if (jwtSecret.length() < MIN_JWT_SECRET_LENGTH) {
			throw new IllegalStateException("JWT_SECRET quá ngắn: cần tối thiểu " + MIN_JWT_SECRET_LENGTH + " ký tự.");
		}
	}

	@Override
	public String toString() {
		// Không in khóa bí mật ra log.
		return "AppSecurityProperties[jwtSecret=***, corsAllowedOrigins=" + corsAllowedOrigins + ", publicApiDocs="
				+ publicApiDocs + "]";
	}
}
