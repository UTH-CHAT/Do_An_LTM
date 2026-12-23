package vn.edu.uth.chat.common.error;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.ConstraintViolationException;

import org.jspecify.annotations.Nullable;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.AuthenticationException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.NativeWebRequest;
import org.springframework.web.context.request.WebRequest;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;

import vn.edu.uth.chat.common.web.RequestIdFilter;

/**
 * Chuyển mọi lỗi trong Spring MVC thành {@link ApiError}.
 * <ul>
 * <li>400 {@code INVALID_REQUEST}: sai kiểu, thiếu trường, JSON hỏng, validation thất bại.</li>
 * <li>404/405 {@code INVALID_REQUEST}: contract v0.4 chưa có mã riêng (xem {@link ApiErrors}).</li>
 * <li>415 {@code UNSUPPORTED_MEDIA_TYPE}.</li>
 * <li>500 {@code INTERNAL_ERROR}: lỗi không lường trước, chỉ ghi chi tiết vào log kèm requestId.</li>
 * </ul>
 * 401/403 do Spring Security xử lý (xem {@code SecurityConfig}).
 */
@RestControllerAdvice
public class GlobalExceptionHandler extends ResponseEntityExceptionHandler {

	private static final Logger log = LoggerFactory.getLogger(GlobalExceptionHandler.class);

	/** Lỗi nghiệp vụ do module ném ra với mã cụ thể. */
	@ExceptionHandler(ApiException.class)
	ResponseEntity<ApiError> handleApiException(ApiException ex, HttpServletRequest request) {
		return build(ex.getStatus(), ex.getCode(), ex.getMessage(), request);
	}

	/** Validation trên tham số method ({@code @Validated}) ngoài cơ chế mặc định của MVC. */
	@ExceptionHandler(ConstraintViolationException.class)
	ResponseEntity<ApiError> handleConstraintViolation(ConstraintViolationException ex, HttpServletRequest request) {
		HttpStatus status = HttpStatus.BAD_REQUEST;
		return build(status, ApiErrors.codeFor(400), ApiErrors.messageFor(400), request);
	}

	/**
	 * Để Spring Security tự trả 401/403 (đúng phân biệt chưa đăng nhập và thiếu quyền).
	 * Ném lại đúng exception gốc thì Spring không ghi log cảnh báo.
	 */
	@ExceptionHandler({ AccessDeniedException.class, AuthenticationException.class })
	void rethrowSecurityException(RuntimeException ex) {
		throw ex;
	}

	@ExceptionHandler(Exception.class)
	ResponseEntity<ApiError> handleUnexpected(Exception ex, HttpServletRequest request) {
		log.error("Unhandled exception, requestId={}", RequestIdFilter.currentRequestId(request), ex);
		HttpStatus status = HttpStatus.INTERNAL_SERVER_ERROR;
		return build(status, ErrorCode.INTERNAL_ERROR, ApiErrors.messageFor(500), request);
	}

	/** Mọi exception chuẩn của Spring MVC đi qua đây: thay thân ProblemDetail bằng ApiError. */
	@Override
	protected @Nullable ResponseEntity<Object> handleExceptionInternal(Exception ex, @Nullable Object body,
			HttpHeaders headers, HttpStatusCode statusCode, WebRequest request) {
		int status = statusCode.value();
		if (status >= 500) {
			log.error("MVC error {}, requestId={}", status, requestId(request), ex);
		}
		HttpHeaders out = new HttpHeaders();
		out.putAll(headers);
		out.setCacheControl("no-store");
		out.setContentType(MediaType.APPLICATION_JSON);
		ApiError error = new ApiError(ApiErrors.codeFor(status), ApiErrors.messageFor(status), requestId(request));
		return new ResponseEntity<>(error, out, statusCode);
	}

	private static ResponseEntity<ApiError> build(HttpStatus status, ErrorCode code, String message,
			HttpServletRequest request) {
		ResponseEntity.BodyBuilder builder = ResponseEntity.status(status)
			.cacheControl(org.springframework.http.CacheControl.noStore())
			.contentType(MediaType.APPLICATION_JSON);
		if (ApiErrorWriter.needsBearerChallenge(code)) {
			builder.header(HttpHeaders.WWW_AUTHENTICATE, "Bearer");
		}
		return builder.body(new ApiError(code, message, RequestIdFilter.currentRequestId(request)));
	}

	private static String requestId(WebRequest request) {
		HttpServletRequest servletRequest = ((NativeWebRequest) request).getNativeRequest(HttpServletRequest.class);
		return servletRequest != null ? RequestIdFilter.currentRequestId(servletRequest)
				: java.util.UUID.randomUUID().toString();
	}
}
