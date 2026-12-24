package vn.edu.uth.chat.messaging;

/**
 * Mã lỗi ứng dụng trên kênh STOMP theo {@code docs/contracts/payloads/error.schema.json} (Contract v0.4).
 */
public enum RealtimeErrorCode {

	INVALID_ENVELOPE(false),
	UNSUPPORTED_VERSION(false),
	UNSUPPORTED_TYPE(false),
	MESSAGE_TOO_LARGE(false),
	ACCESS_DENIED(false),
	MESSAGE_ID_CONFLICT(false),
	RATE_LIMITED(true),
	MAINTENANCE(true),
	TEMPORARY_FAILURE(true);

	private final boolean retryable;

	RealtimeErrorCode(boolean retryable) {
		this.retryable = retryable;
	}

	public boolean isRetryable() {
		return retryable;
	}
}
