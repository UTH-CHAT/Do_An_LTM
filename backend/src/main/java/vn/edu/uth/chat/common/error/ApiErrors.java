package vn.edu.uth.chat.common.error;

import org.springframework.http.HttpStatus;

/**
 * Ánh xạ HTTP status sang mã lỗi và thông báo mặc định.
 * <p>
 * Contract v0.4 chưa có mã riêng cho 404/405, nên tạm dùng {@code INVALID_REQUEST}
 * (giữ đúng enum của {@code ApiError}). Khi contract bổ sung mã thì sửa ở đây.
 */
public final class ApiErrors {

	private ApiErrors() {
	}

	public static ErrorCode codeFor(int status) {
		return switch (status) {
			case 401 -> ErrorCode.AUTH_TOKEN_INVALID;
			case 403 -> ErrorCode.ACCESS_DENIED;
			case 415 -> ErrorCode.UNSUPPORTED_MEDIA_TYPE;
			case 429 -> ErrorCode.RATE_LIMITED;
			default -> status >= 500 ? ErrorCode.INTERNAL_ERROR : ErrorCode.INVALID_REQUEST;
		};
	}

	public static String messageFor(int status) {
		return switch (status) {
			case 400 -> "Dữ liệu yêu cầu không hợp lệ.";
			case 401 -> "Phiên truy cập không hợp lệ hoặc đã hết hạn.";
			case 403 -> "Bạn không có quyền thực hiện yêu cầu này.";
			case 404 -> "Không tìm thấy tài nguyên được yêu cầu.";
			case 405 -> "Phương thức không được hỗ trợ cho đường dẫn này.";
			case 415 -> "Content-Type không được hỗ trợ. Dùng application/json.";
			case 429 -> "Bạn thao tác quá nhanh. Vui lòng thử lại sau.";
			default -> status >= 500 ? "Hệ thống gặp lỗi. Vui lòng thử lại sau." : "Dữ liệu yêu cầu không hợp lệ.";
		};
	}

	public static ApiError of(HttpStatus status, String requestId) {
		return new ApiError(codeFor(status.value()), messageFor(status.value()), requestId);
	}
}
