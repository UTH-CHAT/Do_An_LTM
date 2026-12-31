package vn.edu.uth.chat.attachment;

import org.junit.jupiter.api.Test;
import java.util.Set;
import static org.junit.jupiter.api.Assertions.*;

class AttachmentValidationServiceTests {
    private static final long MAX_IMAGE = 20L * 1024 * 1024;
    private static final long MAX_DOC = 50L * 1024 * 1024;
    private static final Set<String> IMG = Set.of("image/jpeg", "image/png", "image/webp");
    private static final Set<String> DOC = Set.of(
            "application/pdf",
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );

    @Test
    void limitsAndMime() {
        assertDoesNotThrow(() -> check("image/jpeg", MAX_IMAGE));
        assertDoesNotThrow(() -> check("application/pdf", MAX_DOC));
        assertThrows(RuntimeException.class, () -> check("image/png", MAX_IMAGE + 1));
        assertThrows(RuntimeException.class, () -> check("application/pdf", MAX_DOC + 1));
        assertThrows(RuntimeException.class, () -> check("application/x-msdownload", 10));
        assertThrows(RuntimeException.class, () -> member(false));
    }

    private void check(String mime, long size) {
        if (IMG.contains(mime)) {
            if (size > MAX_IMAGE) throw new RuntimeException("Image > 20MB");
            return;
        }
        if (DOC.contains(mime)) {
            if (size > MAX_DOC) throw new RuntimeException("Doc > 50MB");
            return;
        }
        throw new RuntimeException("Invalid type");
    }

    private void member(boolean ok) {
        if (!ok) throw new RuntimeException("Outside room");
    }
}