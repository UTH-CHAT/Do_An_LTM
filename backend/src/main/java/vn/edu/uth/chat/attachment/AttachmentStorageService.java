package vn.edu.uth.chat.attachment;

import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.InputStreamResource;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;
import org.springframework.web.multipart.MultipartFile;

@Service
public class AttachmentStorageService {

    private final Path baseDir;

    public AttachmentStorageService(
            @Value("${app.storage.attachments-dir:./data/attachments}") String attachmentsDir
    ) {
        this.baseDir = Paths.get(attachmentsDir).toAbsolutePath().normalize();
    }

    public String store(Long conversationId, MultipartFile file, AttachmentValidationService.ValidatedFile validated) {
        if (conversationId == null || conversationId <= 0) {
            throw new AttachmentValidationException(
                    HttpStatus.BAD_REQUEST,
                    "INVALID_CONVERSATION_ID",
                    "Mã cuộc trò chuyện không hợp lệ."
            );
        }

        try {
            Files.createDirectories(baseDir);

            String extSuffix = StringUtils.hasText(validated.extension()) ? "." + validated.extension() : "";
            String relativeKey = conversationId + "/" + UUID.randomUUID() + extSuffix;
            Path target = resolveSafePath(relativeKey);

            Files.createDirectories(target.getParent());
            try (InputStream in = file.getInputStream()) {
                Files.copy(in, target, StandardCopyOption.REPLACE_EXISTING);
            }
            return relativeKey;
        } catch (IOException ex) {
            throw new AttachmentValidationException(
                    HttpStatus.INTERNAL_SERVER_ERROR,
                    "STORAGE_WRITE_FAILED",
                    "Không thể lưu tệp lên hệ thống lưu trữ."
            );
        }
    }

    public Resource loadAsResource(String storageKey) {
        Path target = resolveSafePath(storageKey);
        if (!Files.exists(target) || !Files.isRegularFile(target)) {
            throw new AttachmentValidationException(
                    HttpStatus.NOT_FOUND,
                    "ATTACHMENT_FILE_NOT_FOUND",
                    "Không tìm thấy nội dung tệp trên hệ thống lưu trữ."
            );
        }
        try {
            return new InputStreamResource(Files.newInputStream(target));
        } catch (IOException ex) {
            throw new AttachmentValidationException(
                    HttpStatus.INTERNAL_SERVER_ERROR,
                    "STORAGE_READ_FAILED",
                    "Không thể đọc tệp từ hệ thống lưu trữ."
            );
        }
    }

    public void deleteQuietly(String storageKey) {
        if (!StringUtils.hasText(storageKey)) {
            return;
        }
        try {
            Path target = resolveSafePath(storageKey);
            Files.deleteIfExists(target);
        } catch (Exception ignored) {
            // Bỏ qua lỗi dọn file khi rollback để không che lỗi gốc
        }
    }

    private Path resolveSafePath(String storageKey) {
        if (!StringUtils.hasText(storageKey)) {
            throw new AttachmentValidationException(
                    HttpStatus.BAD_REQUEST,
                    "INVALID_STORAGE_KEY",
                    "Khóa lưu trữ tệp không hợp lệ."
            );
        }
        String normalizedKey = storageKey.replace('\\', '/');
        if (normalizedKey.startsWith("/") || normalizedKey.contains(":")) {
            throw new AttachmentValidationException(
                    HttpStatus.BAD_REQUEST,
                    "INVALID_STORAGE_KEY",
                    "Khóa lưu trữ tệp không hợp lệ."
            );
        }
        Path resolved = baseDir.resolve(normalizedKey).normalize();
        if (!resolved.startsWith(baseDir) || resolved.equals(baseDir)) {
            throw new AttachmentValidationException(
                    HttpStatus.BAD_REQUEST,
                    "PATH_TRAVERSAL_BLOCKED",
                    "Đường dẫn tệp không hợp lệ."
            );
        }
        return resolved;
    }
}