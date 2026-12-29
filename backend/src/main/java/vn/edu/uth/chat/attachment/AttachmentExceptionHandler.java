package vn.edu.uth.chat.attachment;

import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.multipart.MaxUploadSizeExceededException;

@RestControllerAdvice(basePackageClasses = AttachmentController.class)
public class AttachmentExceptionHandler {

    @ExceptionHandler(AttachmentValidationException.class)
    public ResponseEntity<?> handleAttachmentException(AttachmentValidationException ex) {
        return ResponseEntity.status(ex.getStatus())
                .body(Map.of(
                        "code", ex.getCode(),
                        "message", ex.getMessage()
                ));
    }

    @ExceptionHandler(MaxUploadSizeExceededException.class)
    public ResponseEntity<?> handleMaxUploadSize(MaxUploadSizeExceededException ex) {
        return ResponseEntity.status(HttpStatus.CONTENT_TOO_LARGE)
                .body(Map.of(
                        "code", "FILE_TOO_LARGE",
                        "message", "Kích thước tệp vượt quá giới hạn cho phép."
                ));
    }
}