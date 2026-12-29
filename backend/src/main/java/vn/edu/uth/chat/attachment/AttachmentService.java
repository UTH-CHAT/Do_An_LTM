package vn.edu.uth.chat.attachment;

import java.time.Instant;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import vn.edu.uth.chat.conversation.ConversationService;

@Service
public class AttachmentService {

    private final AttachmentValidationService validationService;
    private final AttachmentStorageService storageService;
    private final AttachmentRepository attachmentRepository;
    private final ConversationService conversationService;

    public AttachmentService(
            AttachmentValidationService validationService,
            AttachmentStorageService storageService,
            AttachmentRepository attachmentRepository,
            ConversationService conversationService
    ) {
        this.validationService = validationService;
        this.storageService = storageService;
        this.attachmentRepository = attachmentRepository;
        this.conversationService = conversationService;
    }

    public record AttachmentMetadataResponse(
            Long id,
            Long conversationId,
            Long uploaderId,
            AttachmentKind kind,
            String originalFilename,
            String contentType,
            long sizeBytes,
            Instant createdAt
    ) {
        static AttachmentMetadataResponse from(AttachmentEntity entity) {
            return new AttachmentMetadataResponse(
                    entity.getId(),
                    entity.getConversationId(),
                    entity.getUploaderId(),
                    entity.getKind(),
                    entity.getOriginalFilename(),
                    entity.getContentType(),
                    entity.getSizeBytes(),
                    entity.getCreatedAt()
            );
        }
    }

    public record DownloadedAttachment(
            AttachmentEntity entity,
            Resource resource
    ) {}

    @Transactional
    public AttachmentMetadataResponse upload(Long conversationId, Long uploaderId, MultipartFile file) {
        assertMember(conversationId, uploaderId);

        AttachmentValidationService.ValidatedFile validated = validationService.validate(file);
        String storageKey = storageService.store(conversationId, file, validated);

        try {
            AttachmentEntity entity = new AttachmentEntity(
                    conversationId,
                    uploaderId,
                    validated.kind(),
                    validated.originalFilename(),
                    validated.extension(),
                    validated.contentType(),
                    validated.sizeBytes(),
                    storageKey
            );
            AttachmentEntity saved = attachmentRepository.save(entity);
            return AttachmentMetadataResponse.from(saved);
        } catch (RuntimeException ex) {
            storageService.deleteQuietly(storageKey);
            throw ex;
        }
    }

    @Transactional(readOnly = true)
    public DownloadedAttachment download(Long attachmentId, Long requesterId) {
        AttachmentEntity entity = attachmentRepository.findById(attachmentId)
                .orElseThrow(() -> new AttachmentValidationException(
                        HttpStatus.NOT_FOUND,
                        "ATTACHMENT_NOT_FOUND",
                        "Không tìm thấy tệp đính kèm."
                ));

        assertMember(entity.getConversationId(), requesterId);

        Resource resource = storageService.loadAsResource(entity.getStorageKey());
        return new DownloadedAttachment(entity, resource);
    }

    private void assertMember(Long conversationId, Long userId) {
        if (userId == null || conversationId == null || !conversationService.isMember(conversationId, userId)) {
            throw new AttachmentValidationException(
                    HttpStatus.FORBIDDEN,
                    "FORBIDDEN_CONVERSATION_ACCESS",
                    "Bạn không phải thành viên của cuộc trò chuyện này."
            );
        }
    }
}