package vn.edu.uth.chat.attachment;

import java.util.Locale;
import java.util.Map;
import java.util.Set;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;
import org.springframework.web.multipart.MultipartFile;

@Service
public class AttachmentValidationService {

    public static final long MAX_IMAGE_BYTES = 20L * 1024 * 1024;
    public static final long MAX_DOCUMENT_BYTES = 50L * 1024 * 1024;

    private static final Set<String> IMAGE_EXTENSIONS = Set.of("jpg", "jpeg", "png", "webp", "gif");
    private static final Map<String, AttachmentKind> EXTENSION_TO_KIND = Map.of(
            "jpg", AttachmentKind.IMAGE,
            "jpeg", AttachmentKind.IMAGE,
            "png", AttachmentKind.IMAGE,
            "webp", AttachmentKind.IMAGE,
            "gif", AttachmentKind.IMAGE,
            "pdf", AttachmentKind.DOCUMENT,
            "docx", AttachmentKind.DOCUMENT,
            "xlsx", AttachmentKind.DOCUMENT
    );

    public record ValidatedFile(
            String originalFilename,
            String extension,
            String contentType,
            long sizeBytes,
            AttachmentKind kind
    ) {}

    public ValidatedFile validate(MultipartFile file) {
        if (file == null || file.isEmpty() || file.getSize() <= 0) {
            throw new AttachmentValidationException(
                    HttpStatus.BAD_REQUEST,
                    "EMPTY_FILE",
                    "Tệp tải lên rỗng hoặc không hợp lệ."
            );
        }

        String rawName = file.getOriginalFilename();
        String cleanName = StringUtils.hasText(rawName)
                ? StringUtils.getFilename(rawName.replace('\\', '/'))
                : "";
        String ext = StringUtils.getFilenameExtension(cleanName);
        String normalizedExt = ext == null ? "" : ext.toLowerCase(Locale.ROOT);

        AttachmentKind kind = EXTENSION_TO_KIND.get(normalizedExt);
        if (kind == null) {
            throw new AttachmentValidationException(
                    HttpStatus.UNSUPPORTED_MEDIA_TYPE,
                    "UNSUPPORTED_FILE_TYPE",
                    "Chỉ hỗ trợ ảnh (JPG, JPEG, PNG, WEBP, GIF) và tài liệu (PDF, DOCX, XLSX)."
            );
        }

        String contentType = normalizeContentType(file.getContentType());
        if (!isContentTypeCompatible(kind, normalizedExt, contentType)) {
            throw new AttachmentValidationException(
                    HttpStatus.UNSUPPORTED_MEDIA_TYPE,
                    "CONTENT_TYPE_MISMATCH",
                    "Loại nội dung tệp không khớp với định dạng được phép."
            );
        }

        long maxBytes = kind == AttachmentKind.IMAGE ? MAX_IMAGE_BYTES : MAX_DOCUMENT_BYTES;
        if (file.getSize() > maxBytes) {
            long maxMb = maxBytes / (1024L * 1024L);
            throw new AttachmentValidationException(
                    HttpStatus.CONTENT_TOO_LARGE,
                    "FILE_TOO_LARGE",
                    "Tệp vượt quá giới hạn cho phép (" + maxMb + " MB)."
            );
        }

        String resolvedContentType = StringUtils.hasText(contentType)
                ? contentType
                : defaultContentType(normalizedExt);

        return new ValidatedFile(cleanName, normalizedExt, resolvedContentType, file.getSize(), kind);
    }

    private String normalizeContentType(String contentType) {
        if (!StringUtils.hasText(contentType)) {
            return "";
        }
        int semicolon = contentType.indexOf(';');
        String base = semicolon >= 0 ? contentType.substring(0, semicolon) : contentType;
        return base.trim().toLowerCase(Locale.ROOT);
    }

    private boolean isContentTypeCompatible(AttachmentKind kind, String ext, String contentType) {
        if (!StringUtils.hasText(contentType) || "application/octet-stream".equals(contentType)) {
            return true;
        }
        if (kind == AttachmentKind.IMAGE) {
            if (!IMAGE_EXTENSIONS.contains(ext)) {
                return false;
            }
            return switch (ext) {
                case "jpg", "jpeg" -> "image/jpeg".equals(contentType) || "image/pjpeg".equals(contentType);
                case "png" -> "image/png".equals(contentType);
                case "webp" -> "image/webp".equals(contentType);
                case "gif" -> "image/gif".equals(contentType);
                default -> false;
            };
        }
        return switch (ext) {
            case "pdf" -> "application/pdf".equals(contentType);
            case "docx" -> "application/vnd.openxmlformats-officedocument.wordprocessingml.document".equals(contentType);
            case "xlsx" -> "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet".equals(contentType);
            default -> false;
        };
    }

    private String defaultContentType(String ext) {
        return switch (ext) {
            case "jpg", "jpeg" -> "image/jpeg";
            case "png" -> "image/png";
            case "webp" -> "image/webp";
            case "gif" -> "image/gif";
            case "pdf" -> "application/pdf";
            case "docx" -> "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
            case "xlsx" -> "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
            default -> "application/octet-stream";
        };
    }
}