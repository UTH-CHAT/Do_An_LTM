package vn.edu.uth.chat.attachment;

import org.springframework.http.HttpStatus;

public class AttachmentValidationException extends RuntimeException {

    private final HttpStatus status;
    private final String code;

    public AttachmentValidationException(HttpStatus status, String code, String message) {
        super(message);
        this.status = status;
        this.code = code;
    }

    public HttpStatus getStatus() {
        return status;
    }

    public String getCode() {
        return code;
    }
}
