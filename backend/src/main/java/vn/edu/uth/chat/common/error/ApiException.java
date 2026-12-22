package vn.edu.uth.chat.common.error;

import org.springframework.http.HttpStatus;

/**
 * Ném từ code nghiệp vụ khi cần trả một lỗi cụ thể theo contract,
 * ví dụ {@code throw new ApiException(HttpStatus.UNAUTHORIZED, ErrorCode.INVALID_CREDENTIALS, "...")}.
 */
public class ApiException extends RuntimeException {

	private final HttpStatus status;
	private final ErrorCode code;

	public ApiException(HttpStatus status, ErrorCode code, String message) {
		super(message);
		this.status = status;
		this.code = code;
	}

	public HttpStatus getStatus() {
		return status;
	}

	public ErrorCode getCode() {
		return code;
	}
}
