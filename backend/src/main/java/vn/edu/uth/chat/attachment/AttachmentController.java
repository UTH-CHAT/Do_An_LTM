package vn.edu.uth.chat.attachment;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import org.springframework.core.io.Resource;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api")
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
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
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

        String encodedFilename = URLEncoder.encode(entity.getOriginalFilename(), StandardCharsets.UTF_8)
                .replace("+", "%20");

        ContentDisposition disposition = ContentDisposition.attachment()
                .filename(entity.getOriginalFilename(), StandardCharsets.UTF_8)
                .build();

        return ResponseEntity.ok()
                .contentType(mediaType)
                .header(HttpHeaders.CONTENT_DISPOSITION, disposition.toString())
                .header("X-Content-Filename-UTF8", encodedFilename)
                .body(downloaded.resource());
    }

    private MediaType parseMediaType(String contentType) {
        try {
            return MediaType.parseMediaType(contentType);
        } catch (Exception ex) {
            return MediaType.APPLICATION_OCTET_STREAM;
        }
    }

    private Long extractUserId(Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated()) {
            throw new AttachmentValidationException(
                    HttpStatus.UNAUTHORIZED,
                    "UNAUTHORIZED",
                    "Chưa xác thực người dùng."
            );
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

        throw new AttachmentValidationException(
                HttpStatus.UNAUTHORIZED,
                "INVALID_PRINCIPAL",
                "Không xác định được người dùng hiện tại."
        );
    }
}