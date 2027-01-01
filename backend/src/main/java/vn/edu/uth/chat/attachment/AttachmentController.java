package vn.edu.uth.chat.attachment;

import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.media.Schema;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.regex.Pattern;
import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;
import vn.edu.uth.chat.common.error.ApiErrors;
import vn.edu.uth.chat.common.error.ApiException;
import vn.edu.uth.chat.common.error.ErrorCode;

@RestController
@RequestMapping("/api/v1")
public class AttachmentController {

    static final int DEFAULT_LIMIT = 50;

    static final int MAX_LIMIT = 100;

    private static final Pattern ID = Pattern.compile("[1-9][0-9]{0,63}");

    private static final Pattern LIMIT = Pattern.compile("[1-9][0-9]{0,2}");

    private final AttachmentService attachmentService;

    public AttachmentController(AttachmentService attachmentService) {
        this.attachmentService = attachmentService;
    }

    @PostMapping(
            value = "/conversations/{conversationId}/attachments",
            consumes = MediaType.MULTIPART_FORM_DATA_VALUE
    )
    public ResponseEntity<AttachmentService.AttachmentMetadataResponse> upload(
            @PathVariable Long conversationId,
            @RequestParam("file") MultipartFile file,
            Authentication authentication
    ) {
        Long userId = extractUserId(authentication);
        AttachmentService.AttachmentMetadataResponse response =
                attachmentService.upload(conversationId, userId, file);
        return ResponseEntity.status(HttpStatus.CREATED)
                .cacheControl(CacheControl.noStore())
                .body(response);
    }

    /** Tham số nhận dạng chuỗi rồi tự kiểm, để giá trị rỗng hay {@code 0x10} cũng bị từ chối như API lịch sử. */
    @GetMapping("/attachments")
    public ResponseEntity<AttachmentListResponse> list(
            @RequestParam(required = false) String conversationId,
            @RequestParam(required = false) String beforeId,
            @Parameter(schema = @Schema(type = "integer", minimum = "1", maximum = "100", defaultValue = "50"))
            @RequestParam(required = false) String limit,
            Authentication authentication
    ) {
        Long userId = extractUserId(authentication);
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(attachmentService.listSent(userId, parseId(conversationId), parseId(beforeId),
                        parseLimit(limit)));
    }

    @GetMapping("/attachments/{attachmentId}/download")
    public ResponseEntity<Resource> download(
            @PathVariable Long attachmentId,
            Authentication authentication
    ) {
        Long userId = extractUserId(authentication);
        AttachmentService.DownloadedAttachment downloaded =
                attachmentService.download(attachmentId, userId);

        AttachmentEntity entity = downloaded.entity();
        MediaType mediaType = parseMediaType(entity.getContentType());

        String rawFilename = entity.getOriginalFilename();
        String safeFilename = (rawFilename == null || rawFilename.isBlank())
                ? "attachment-" + attachmentId
                : rawFilename;

        String encodedFilename = URLEncoder.encode(safeFilename, StandardCharsets.UTF_8)
                .replace("+", "%20");

        ContentDisposition disposition = ContentDisposition.attachment()
                .filename(safeFilename, StandardCharsets.UTF_8)
                .build();

        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .contentType(mediaType)
                .header(HttpHeaders.CONTENT_DISPOSITION, disposition.toString())
                .header("X-Content-Filename-UTF8", encodedFilename)
                .body(downloaded.resource());
    }

    private static Long parseId(String raw) {
        if (raw == null) {
            return null;
        }
        if (!ID.matcher(raw).matches()) {
            throw invalidRequest();
        }
        try {
            return Long.valueOf(raw);
        } catch (NumberFormatException ex) {
            // Đúng định dạng contract nhưng lớn hơn BIGINT: không có bản ghi nào mang id này.
            return Long.MAX_VALUE;
        }
    }

    private static int parseLimit(String raw) {
        if (raw == null) {
            return DEFAULT_LIMIT;
        }
        if (!LIMIT.matcher(raw).matches() || Integer.parseInt(raw) > MAX_LIMIT) {
            throw invalidRequest();
        }
        return Integer.parseInt(raw);
    }

    private static ApiException invalidRequest() {
        return new ApiException(HttpStatus.BAD_REQUEST, ErrorCode.INVALID_REQUEST, ApiErrors.messageFor(400));
    }

    private MediaType parseMediaType(String contentType) {
        if (contentType == null || contentType.isBlank()) {
            return MediaType.APPLICATION_OCTET_STREAM;
        }
        try {
            return MediaType.parseMediaType(contentType);
        } catch (Exception ex) {
            return MediaType.APPLICATION_OCTET_STREAM;
        }
    }

    private Long extractUserId(Authentication authentication) {
        if (authentication == null
                || !authentication.isAuthenticated()
                || authentication instanceof AnonymousAuthenticationToken) {
            throw unauthorized("Chưa xác thực người dùng.");
        }

        String name = authentication.getName();
        if (name != null && !name.isBlank()) {
            try {
                return Long.parseLong(name.trim());
            } catch (NumberFormatException ignored) {
            }
        }

        Object principal = authentication.getPrincipal();
        if (principal instanceof Long id) {
            return id;
        }
        if (principal instanceof String s) {
            try {
                return Long.parseLong(s.trim());
            } catch (NumberFormatException ignored) {
            }
        }

        throw unauthorized("Không xác định được người dùng hiện tại.");
    }

 private ApiException unauthorized(String message) {
        return new ApiException(HttpStatus.UNAUTHORIZED, ErrorCode.AUTH_TOKEN_INVALID, message);
    }
}