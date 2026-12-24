package vn.edu.uth.chat.messaging;

/** Ngoại lệ xác thực/phân quyền trên kênh STOMP, mang mã lỗi ổn định cho header {@code x-uth-error-code}. */
class StompAuthException extends RuntimeException {

	private final String errorCode;

	private final boolean closeSession;

	StompAuthException(String errorCode, String message, boolean closeSession) {
		super(message);
		this.errorCode = errorCode;
		this.closeSession = closeSession;
	}

	String getErrorCode() {
		return errorCode;
	}

	boolean shouldCloseSession() {
		return closeSession;
	}
}
