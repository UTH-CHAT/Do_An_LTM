package vn.edu.uth.chat.attachment;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.notNullValue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.nio.charset.StandardCharsets;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.AuthorityUtils;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

class AttachmentControllerTests {

    private AttachmentService attachmentService;
    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        attachmentService = mock(AttachmentService.class);
        AttachmentController controller = new AttachmentController(attachmentService);

        mockMvc = MockMvcBuilders.standaloneSetup(controller)
                .setControllerAdvice(new AttachmentExceptionHandler())
                .build();
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void upload_validAttachment_returns201WithNoStore() throws Exception {
        MockMultipartFile file = new MockMultipartFile(
                "file",
                "photo.png",
                MediaType.IMAGE_PNG_VALUE,
                "png-bytes".getBytes(StandardCharsets.UTF_8)
        );

        AttachmentService.AttachmentMetadataResponse metadata =
                mock(AttachmentService.AttachmentMetadataResponse.class);
        when(attachmentService.upload(eq(10L), eq(100L), any())).thenReturn(metadata);

        mockMvc.perform(multipart("/api/v1/conversations/{conversationId}/attachments", 10L)
                        .file(file)
                        .with(authUser(100L)))
                .andExpect(status().isCreated())
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, containsString("no-store")));
    }

    @Test
    void upload_invalidContentType_returns400WithNoStoreAndRequestId() throws Exception {
        MockMultipartFile file = new MockMultipartFile(
                "file",
                "malware.exe",
                MediaType.APPLICATION_OCTET_STREAM_VALUE,
                "exe".getBytes(StandardCharsets.UTF_8)
        );

        doThrow(new AttachmentValidationException(
                HttpStatus.BAD_REQUEST,
                "INVALID_CONTENT_TYPE",
                "Định dạng tệp không được hỗ trợ."
        )).when(attachmentService).upload(eq(10L), eq(100L), any());

        mockMvc.perform(multipart("/api/v1/conversations/{conversationId}/attachments", 10L)
                        .file(file)
                        .with(authUser(100L))
                        .header("X-Request-Id", "req-400"))
                .andExpect(status().isBadRequest())
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, containsString("no-store")))
                .andExpect(jsonPath("$.code").value("INVALID_CONTENT_TYPE"))
                .andExpect(jsonPath("$.requestId").value("req-400"));
    }

    @Test
    void upload_exceedingSizeLimit_returns413WithNoStoreAndRequestId() throws Exception {
        MockMultipartFile file = new MockMultipartFile(
                "file",
                "big.bin",
                MediaType.APPLICATION_OCTET_STREAM_VALUE,
                new byte[16]
        );

        doThrow(new AttachmentValidationException(
                HttpStatus.CONTENT_TOO_LARGE,
                "FILE_TOO_LARGE",
                "Kích thước tệp vượt quá giới hạn cho phép."
        )).when(attachmentService).upload(eq(10L), eq(100L), any());

        mockMvc.perform(multipart("/api/v1/conversations/{conversationId}/attachments", 10L)
                        .file(file)
                        .with(authUser(100L)))
                .andExpect(status().isContentTooLarge())
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, containsString("no-store")))
                .andExpect(jsonPath("$.code").value("FILE_TOO_LARGE"))
                .andExpect(jsonPath("$.requestId", notNullValue()));
    }

    @Test
    void upload_outsideConversation_returns403Forbidden() throws Exception {
        MockMultipartFile file = new MockMultipartFile(
                "file",
                "doc.pdf",
                MediaType.APPLICATION_PDF_VALUE,
                "pdf".getBytes(StandardCharsets.UTF_8)
        );

        doThrow(new AttachmentValidationException(
                HttpStatus.FORBIDDEN,
                "FORBIDDEN",
                "Không có quyền tải tệp lên cuộc trò chuyện này."
        )).when(attachmentService).upload(eq(10L), eq(100L), any());

        mockMvc.perform(multipart("/api/v1/conversations/{conversationId}/attachments", 10L)
                        .file(file)
                        .with(authUser(100L)))
                .andExpect(status().isForbidden())
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, containsString("no-store")))
                .andExpect(jsonPath("$.code").value("FORBIDDEN"))
                .andExpect(jsonPath("$.requestId", notNullValue()));
    }

    @Test
    void download_outsideConversation_returns403Forbidden() throws Exception {
        doThrow(new AttachmentValidationException(
                HttpStatus.FORBIDDEN,
                "FORBIDDEN",
                "Không có quyền tải tệp này."
        )).when(attachmentService).download(55L, 100L);

        mockMvc.perform(get("/api/v1/attachments/{attachmentId}/download", 55L)
                        .with(authUser(100L)))
                .andExpect(status().isForbidden())
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, containsString("no-store")))
                .andExpect(jsonPath("$.code").value("FORBIDDEN"))
                .andExpect(jsonPath("$.requestId", notNullValue()));
    }

    @Test
    void download_validAttachment_returns200WithNoStore() throws Exception {
        AttachmentEntity entity = mock(AttachmentEntity.class);
        when(entity.getContentType()).thenReturn(MediaType.TEXT_PLAIN_VALUE);
        when(entity.getOriginalFilename()).thenReturn("note.txt");

        AttachmentService.DownloadedAttachment downloaded =
                new AttachmentService.DownloadedAttachment(
                        entity,
                        new ByteArrayResource("hello".getBytes(StandardCharsets.UTF_8))
                );

        when(attachmentService.download(55L, 100L)).thenReturn(downloaded);

        mockMvc.perform(get("/api/v1/attachments/{attachmentId}/download", 55L)
                        .with(authUser(100L)))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, containsString("no-store")))
                .andExpect(header().string(HttpHeaders.CONTENT_DISPOSITION, containsString("note.txt")));
    }

    private RequestPostProcessor authUser(Long userId) {
        return request -> {
            UsernamePasswordAuthenticationToken auth =
                    new UsernamePasswordAuthenticationToken(
                            String.valueOf(userId),
                            null,
                            AuthorityUtils.NO_AUTHORITIES
                    );
            SecurityContext context = SecurityContextHolder.createEmptyContext();
            context.setAuthentication(auth);
            SecurityContextHolder.setContext(context);
            request.setUserPrincipal(auth);
            return request;
        };
    }
}