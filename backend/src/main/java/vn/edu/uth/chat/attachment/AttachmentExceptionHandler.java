package vn.edu.uth.chat.attachment;

import jakarta.servlet.http.HttpServletRequest;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;
import org.slf4j.MDC;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.multipart.MaxUploadSizeExceededException;

@RestControllerAdvice(assignableTypes = AttachmentController.class)
public class AttachmentExceptionHandler {

    @ExceptionHandler(AttachmentValidationException.class)
   public ResponseEntity<?> handleAttachmentValidation(
            AttachmentValidationException ex,
            HttpServletRequest request
    ) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("code", ex.getCode());
        body.put("message", ex.getMessage());
        body.put("requestId", resolveRequestId(request));
        body.put("timestamp", Instant.now().toString());

        return ResponseEntity.status(ex.getStatus())
                .cacheControl(CacheControl.noStore())
                .body(body);
    }

    @ExceptionHandler(MaxUploadSizeExceededException.class)
    public ResponseEntity<?> handleMaxUploadSize(
            MaxUploadSizeExceededException ex,
            HttpServletRequest request
    ) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("code", "FILE_TOO_LARGE");
        body.put("message", "Kích thước tệp vượt quá giới hạn cho phép.");
        body.put("requestId", resolveRequestId(request));
        body.put("timestamp", Instant.now().toString());

        return ResponseEntity.status(HttpStatus.CONTENT_TOO_LARGE)
                .cacheControl(CacheControl.noStore())
                .body(body);
    }

    private String resolveRequestId(HttpServletRequest request) {
        String fromMdc = MDC.get("requestId");
        if (fromMdc != null && !fromMdc.isBlank()) {
            return fromMdc.trim();
        }
        if (request != null) {
            String fromHeader = request.getHeader("X-Request-Id");
            if (fromHeader != null && !fromHeader.isBlank()) {
                return fromHeader.trim();
            }
        }
        return UUID.randomUUID().toString();
    }
}