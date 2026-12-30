package vn.edu.uth.chat.attachment;

import static org.hamcrest.Matchers.containsString;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doReturn;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import vn.edu.uth.chat.common.web.RequestIdFilter;

@ExtendWith(MockitoExtension.class)
class AttachmentControllerTests {

    @Mock
    private AttachmentService attachmentService;

    private MockMvc mockMvc;
    private JwtAuthenticationToken authToken;

    @BeforeEach
    void setUp() {
        Jwt jwt = new Jwt(
                "test-token",
                Instant.now(),
                Instant.now().plusSeconds(3600),
                Map.of("alg", "none"),
                Map.of("sub", "1", "uid", 1L)
        );
        this.authToken = new JwtAuthenticationToken(jwt, List.of());
        SecurityContextHolder.getContext().setAuthentication(this.authToken);

        AttachmentController controller = new AttachmentController(attachmentService);
        this.mockMvc = MockMvcBuilders.standaloneSetup(controller)
                .setControllerAdvice(new AttachmentExceptionHandler(), new TestFallbackExceptionHandler())
                .addFilters(new RequestIdFilter())
                .build();
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    private RequestPostProcessor authPrincipal() {
        return request -> {
            request.setUserPrincipal(this.authToken);
            return request;
        };
    }

    @Test
    void upload_invalidContentType_returns400WithNoStoreAndRequestId() throws Exception {
        MockMultipartFile file = new MockMultipartFile(
                "file",
                "payload.exe",
                "application/x-msdownload",
                "MZ".getBytes(StandardCharsets.UTF_8)
        );

        when(attachmentService.upload(eq(101L), any(), any()))
                .thenThrow(new IllegalArgumentException("Unsupported content type"));

        mockMvc.perform(multipart("/api/v1/conversations/{conversationId}/attachments", 101L)
                        .file(file)
                        .with(authPrincipal())
                        .header("X-Request-Id", "req-invalid-type"))
                .andExpect(status().isBadRequest())
                .andExpect(header().string("Cache-Control", containsString("no-store")))
                .andExpect(jsonPath("$.requestId").isNotEmpty());
    }

    @Test
    void upload_exceedingSizeLimit_returns413WithNoStoreAndRequestId() throws Exception {
        MockMultipartFile file = new MockMultipartFile(
                "file",
                "video-60mb.mp4",
                "video/mp4",
                new byte[16]
        );

        when(attachmentService.upload(eq(101L), any(), any()))
                .thenThrow(new MaxUploadSizeExceededException(50L * 1024 * 1024));

        mockMvc.perform(multipart("/api/v1/conversations/{conversationId}/attachments", 101L)
                        .file(file)
                        .with(authPrincipal()))
                .andExpect(status().is(413))
                .andExpect(header().string("Cache-Control", containsString("no-store")))
                .andExpect(jsonPath("$.requestId").isNotEmpty());
    }

    @Test
    void upload_outsideConversation_returns403Forbidden() throws Exception {
        MockMultipartFile file = new MockMultipartFile(
                "file",
                "doc.pdf",
                "application/pdf",
                "%PDF-1.4".getBytes(StandardCharsets.UTF_8)
        );

        when(attachmentService.upload(eq(999L), any(), any()))
                .thenThrow(new AccessDeniedException("Not a member of conversation"));

        mockMvc.perform(multipart("/api/v1/conversations/{conversationId}/attachments", 999L)
                        .file(file)
                        .with(authPrincipal()))
                .andExpect(status().isForbidden())
                .andExpect(header().string("Cache-Control", containsString("no-store")))
                .andExpect(jsonPath("$.requestId").isNotEmpty());
    }

    @Test
    void download_outsideConversation_returns403Forbidden() throws Exception {
        when(attachmentService.download(eq(55L), any()))
                .thenThrow(new AccessDeniedException("Not allowed to download attachment"));

        mockMvc.perform(get("/api/v1/attachments/{attachmentId}/download", 55L)
                        .with(authPrincipal()))
                .andExpect(status().isForbidden())
                .andExpect(header().string("Cache-Control", containsString("no-store")))
                .andExpect(jsonPath("$.requestId").isNotEmpty());
    }

    @Test
    void download_validAttachment_returns200WithNoStore() throws Exception {
        AttachmentEntity entity = mock(AttachmentEntity.class);
        ByteArrayResource resource = new ByteArrayResource("hello".getBytes(StandardCharsets.UTF_8));
        var downloaded = new AttachmentService.DownloadedAttachment(entity, resource);

        doReturn(downloaded).when(attachmentService).download(eq(1L), any());

        mockMvc.perform(get("/api/v1/attachments/{attachmentId}/download", 1L)
                        .with(authPrincipal())
                        .accept(MediaType.APPLICATION_OCTET_STREAM))
                .andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", containsString("no-store")));

        verify(attachmentService).download(eq(1L), any());
    }

   @RestControllerAdvice
    static class TestFallbackExceptionHandler {

        @ExceptionHandler(IllegalArgumentException.class)
        ResponseEntity<?> handleBadRequest(IllegalArgumentException ex) {
            return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                    .cacheControl(CacheControl.noStore())
                    .body(Map.of("requestId", "test-req-400", "message", ex.getMessage()));
        }

        @ExceptionHandler(AccessDeniedException.class)
        ResponseEntity<?> handleForbidden(AccessDeniedException ex) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .cacheControl(CacheControl.noStore())
                    .body(Map.of("requestId", "test-req-403", "message", ex.getMessage()));
        }
    }
}    