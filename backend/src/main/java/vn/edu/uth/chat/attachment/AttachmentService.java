package vn.edu.uth.chat.attachment;

import java.util.List;
import org.springframework.core.io.Resource;
import org.springframework.data.domain.Limit;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import vn.edu.uth.chat.common.error.ApiErrors;
import vn.edu.uth.chat.common.error.ApiException;
import vn.edu.uth.chat.common.error.ErrorCode;
import vn.edu.uth.chat.conversation.ConversationService;
import vn.edu.uth.chat.user.UserService;

@Service
public class AttachmentService {

    private final AttachmentValidationService validationService;
    private final AttachmentStorageService storageService;
    private final AttachmentRepository attachmentRepository;
    private final ConversationService conversationService;
    private final UserService userService;

    public AttachmentService(
            AttachmentValidationService validationService,
            AttachmentStorageService storageService,
            AttachmentRepository attachmentRepository,
            ConversationService conversationService,
            UserService userService
    ) {
        this.validationService = validationService;
        this.storageService = storageService;
        this.attachmentRepository = attachmentRepository;
        this.conversationService = conversationService;
        this.userService = userService;
    }

   public record AttachmentMetadataResponse(
            String id,
            String fileName,
            String contentType,
            long size
    ) {
        static AttachmentMetadataResponse from(AttachmentEntity entity) {
            if (entity == null) {
                return null;
            }
            return new AttachmentMetadataResponse(
                    entity.getId() == null ? null : String.valueOf(entity.getId()),
                    entity.getOriginalFilename(),
                    entity.getContentType(),
                    entity.getSizeBytes()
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

    /**
     * Một trang tệp đã gửi mà {@code userId} được xem, mới nhất trước.
     *
     * @param conversationId {@code null} để lấy mọi phòng của người dùng
     * @param beforeId {@code null} để lấy trang mới nhất
     */
    @Transactional(readOnly = true)
    public AttachmentListResponse listSent(Long userId, Long conversationId, Long beforeId, int limit) {
        if (!userService.isActive(userId)) {
            throw new ApiException(HttpStatus.FORBIDDEN, ErrorCode.ACCESS_DENIED, ApiErrors.messageFor(403));
        }
        if (conversationId != null) {
            assertMember(conversationId, userId);
        }

        // Lấy dư một tệp để biết còn trang cũ hơn hay không.
        List<SentAttachment> rows = attachmentRepository.findSentForMember(userId, conversationId,
                beforeId == null ? Long.MAX_VALUE : beforeId, Limit.of(limit + 1));
        boolean hasOlder = rows.size() > limit;
        List<SentAttachment> page = hasOlder ? rows.subList(0, limit) : rows;

        return new AttachmentListResponse(
                page.stream().map(AttachmentListResponse.Item::from).toList(),
                hasOlder ? page.getLast().id().toString() : null
        );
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