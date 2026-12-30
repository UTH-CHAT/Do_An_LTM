package vn.edu.uth.chat.attachment;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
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
import vn.edu.uth.chat.common.error.ApiException;
import vn.edu.uth.chat.common.error.ErrorCode;

@RestController
@RequestMapping("/api/v1")
public class AttachmentController {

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
        // Nếu phần đầu ErrorCode.java có UNAUTHORIZED thì đổi ErrorCode.ACCESS_DENIED thành ErrorCode.UNAUTHORIZED
        return new ApiException(HttpStatus.UNAUTHORIZED, ErrorCode.ACCESS_DENIED, message);
    }
}