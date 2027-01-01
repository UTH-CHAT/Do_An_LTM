package vn.edu.uth.chat.attachment;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;
import vn.edu.uth.chat.IntegrationTest;
import vn.edu.uth.chat.TestAccounts;
import vn.edu.uth.chat.TestSessions;
import vn.edu.uth.chat.user.User;
import vn.edu.uth.chat.user.UserRepository;

/** GET /api/v1/attachments với MySQL thật. Ghi thẳng bảng attachments để tự chọn id, không cần tệp trên đĩa. */
class AttachmentListTests extends IntegrationTest {

    private static final long ROOM_101 = 101L;

    private static final long ROOM_103 = 103L;

    @Autowired
    MockMvc mvc;

    @Autowired
    JsonMapper json;

    @Autowired
    UserRepository users;

    @Autowired
    PasswordEncoder passwordEncoder;

    @Autowired
    JwtEncoder jwtEncoder;

    @Autowired
    JdbcTemplate jdbc;

    Member userA;

    Member userB;

    Member userC;

    record Member(Long id, String token) {
    }

    record Page(List<Map<String, Object>> items, String nextBeforeId) {
        List<String> ids() {
            return items.stream().map(item -> item.get("id").toString()).toList();
        }
    }

    @BeforeEach
    void setup() {
        userA = createMember();
        userB = createMember();
        userC = createMember();
        insertRoom(ROOM_101, "DIRECT", userA, userB);
        insertRoom(ROOM_103, "GROUP", userA, userB, userC);
    }

    @AfterEach
    void cleanup() {
        jdbc.update("DELETE FROM conversations WHERE id IN (?, ?)", ROOM_101, ROOM_103);
    }

    @Test
    void membersSeeEachOthersFilesInContractShape() throws Exception {
        insertAttachment(1, ROOM_101, userA, "IMAGE", "ảnh.png");
        String messageOfA = sendTag(ROOM_101, userA, "image", 1);
        insertAttachment(2, ROOM_101, userB, "DOCUMENT", "báo cáo.pdf");
        sendTag(ROOM_101, userB, "file", 2);

        MockHttpServletResponse response = list(userB);

        assertThat(response.getStatus()).isEqualTo(200);
        assertThat(response.getHeader("Cache-Control")).isEqualTo("no-store");
        assertThat(parse(response)).containsOnlyKeys("items", "nextBeforeId").containsEntry("nextBeforeId", null);
        assertThat(page(response).ids()).containsExactly("2", "1");
        assertThat(page(list(userA)).ids()).containsExactly("2", "1");

        Map<String, Object> item = page(response).items().getLast();
        assertThat(item).containsOnlyKeys("id", "fileName", "contentType", "size", "kind", "conversationId",
                "uploaderId", "uploaderName", "messageId", "createdAt")
            .containsEntry("id", "1")
            .containsEntry("fileName", "ảnh.png")
            .containsEntry("contentType", "image/png")
            .containsEntry("size", 1234)
            .containsEntry("kind", "IMAGE")
            .containsEntry("conversationId", "101")
            .containsEntry("uploaderId", userA.id().toString())
            .containsEntry("uploaderName", "Người dùng thử")
            .containsEntry("messageId", messageOfA);
        assertThat(item.get("createdAt").toString()).matches("\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}Z");
    }

    @Test
    void outsiderNeverSeesFilesOfRoom101() throws Exception {
        insertSent(1, ROOM_101, userA);
        insertSent(2, ROOM_103, userA);

        assertThat(page(list(userC)).ids()).containsExactly("2");
        MockHttpServletResponse denied = list(userC, "conversationId", "101");
        assertError(denied, 403, "FORBIDDEN_CONVERSATION_ACCESS");
        assertThat(denied.getContentAsString(StandardCharsets.UTF_8)).doesNotContain("tep-1");
        // Phòng không tồn tại và id lớn hơn BIGINT trả giống phòng lạ.
        assertError(list(userC, "conversationId", "999999"), 403, "FORBIDDEN_CONVERSATION_ACCESS");
        assertError(list(userC, "conversationId", "9".repeat(64)), 403, "FORBIDDEN_CONVERSATION_ACCESS");
    }

    @Test
    void conversationIdFiltersToOneRoom() throws Exception {
        insertSent(1, ROOM_101, userA);
        insertSent(2, ROOM_103, userA);

        assertThat(page(list(userA)).ids()).containsExactly("2", "1");
        assertThat(page(list(userA, "conversationId", "101")).ids()).containsExactly("1");
        assertThat(page(list(userA, "conversationId", "103")).ids()).containsExactly("2");
    }

    @Test
    void leavingRoomHidesItsFilesEvenOwnOnesButOthersKeepThem() throws Exception {
        insertSent(1, ROOM_103, userC);
        insertSent(2, ROOM_103, userA);
        assertThat(page(list(userC)).ids()).containsExactly("2", "1");

        jdbc.update("DELETE FROM conversation_members WHERE conversation_id = ? AND user_id = ?", ROOM_103,
                userC.id());

        assertThat(page(list(userC)).ids()).isEmpty();
        assertError(list(userC, "conversationId", "103"), 403, "FORBIDDEN_CONVERSATION_ACCESS");
        assertThat(page(list(userA)).ids()).containsExactly("2", "1");
    }

    @Test
    void unsentFilesAreHiddenEvenFromUploader() throws Exception {
        insertAttachment(1, ROOM_101, userA, "IMAGE", "huy.png");
        // Những tin này không chứng minh A đã gửi tệp 1 trong phòng 101.
        sendTag(ROOM_101, userB, "image", 1);
        sendTag(ROOM_103, userA, "image", 1);
        sendText(ROOM_101, userA, "xem [uth-attachment:image|id=1|name=huy.png]");
        sendText(ROOM_101, userA, "[uth-attachment:video|id=1|name=huy.png]");

        assertThat(page(list(userA)).ids()).isEmpty();

        sendTag(ROOM_101, userA, "image", 1);
        assertThat(page(list(userA)).ids()).containsExactly("1");
    }

    @Test
    void malformedHandTypedTagsNeverMatchAnyFileNorBreakTheList() throws Exception {
        insertSent(5, ROOM_101, userA);
        insertAttachment(1, ROOM_101, userA, "IMAGE", "mot.png");
        insertAttachment(12, ROOM_101, userA, "IMAGE", "muoi-hai.png");

        List<String> badIds = List.of("12abc", "abc12", "012", "0", "", " 12", "12 ", "+12", "-12", "1.2", "12\n", "0x12",
                "1e1", "１２", "9223372036854775808", "9999999999999999999",
                // 2^64 + 12: không được tràn số thành 12.
                "18446744073709551628", "9".repeat(200));
        List<String> tags = new ArrayList<>(badIds.stream().map(id -> "[uth-attachment:image|id=" + id + "|name=x]").toList());
        tags.addAll(List.of("[uth-attachment:image|id=12", "[uth-attachment:image|id=12]", "[uth-attachment:image|name=x|id=12|",
                "[uth-attachment:image||id=12|name=x]", "[uth-attachment:|id=12|name=x]", "[uth-attachment:imagefile|id=12|name=x]",
                "[UTH-ATTACHMENT:image|id=12|name=x]", "[uth-attachment:IMAGE|id=12|name=x]", "[uth-attachment:image|ID=12|name=x]",
                " [uth-attachment:image|id=12|name=x]", "\n[uth-attachment:image|id=12|name=x]",
                "chào\n[uth-attachment:file|id=12|name=x]", "[uth-attachment:image|id=12abc|id=12|name=x]"));
        for (String tag : tags) {
            sendText(ROOM_101, userA, tag);
            assertThat(page(list(userA)).ids()).as(tag).containsExactly("5");
            assertThat(page(list(userA, "conversationId", "101")).ids()).as(tag).containsExactly("5");
        }

        String valid = sendTag(ROOM_101, userA, "file", 12);
        Page page = page(list(userA));
        assertThat(page.ids()).containsExactly("12", "5");
        assertThat(page.items().getFirst()).containsEntry("messageId", valid);
    }

    @Test
    void tagTypedBySomeoneElseDoesNotRevealUnsentFile() throws Exception {
        insertAttachment(1, ROOM_103, userA, "DOCUMENT", "chua-gui.pdf");
        sendTag(ROOM_103, userB, "file", 1);
        sendTag(ROOM_103, userC, "image", 1);

        for (Member reader : List.of(userA, userB, userC)) {
            assertThat(page(list(reader)).ids()).isEmpty();
            assertThat(page(list(reader, "conversationId", "103")).ids()).isEmpty();
        }

        // A gửi thật thì tin gốc là tin của A, không phải tin gõ tay có seq nhỏ hơn.
        String messageOfA = sendTag(ROOM_103, userA, "file", 1);
        Page page = page(list(userB));
        assertThat(page.ids()).containsExactly("1");
        assertThat(page.items().getFirst()).containsEntry("messageId", messageOfA);
    }

    @Test
    void idOneDoesNotMatchIdTwelve() throws Exception {
        insertAttachment(1, ROOM_101, userA, "IMAGE", "mot.png");
        insertAttachment(2, ROOM_101, userA, "IMAGE", "hai.png");
        insertAttachment(12, ROOM_101, userA, "IMAGE", "muoi-hai.png");

        sendTag(ROOM_101, userA, "image", 12);
        assertThat(page(list(userA)).ids()).containsExactly("12");

        sendTag(ROOM_101, userA, "image", 1);
        assertThat(page(list(userA)).ids()).containsExactly("12", "1");
    }

    @Test
    void fileMentionedByManyMessagesAppearsOnceWithFirstMessage() throws Exception {
        insertAttachment(1, ROOM_101, userA, "IMAGE", "a.png");
        String first = sendTag(ROOM_101, userA, "image", 1);
        sendTag(ROOM_101, userA, "image", 1);
        sendTag(ROOM_101, userA, "file", 1);

        Page page = page(list(userA));

        assertThat(page.ids()).containsExactly("1");
        assertThat(page.items().getFirst()).containsEntry("messageId", first);
    }

    @Test
    void pagesHaveNoDuplicatesOrGapsEvenWhenNewFilesArriveInBetween() throws Exception {
        List<String> expected = new ArrayList<>();
        for (int id = 1; id <= 10; id++) {
            insertSent(id, id % 2 == 0 ? ROOM_101 : ROOM_103, userA);
            expected.addFirst(Integer.toString(id));
        }

        List<String> collected = new ArrayList<>();
        int pages = 0;
        String beforeId = null;
        do {
            Page page = page(beforeId == null ? list(userB, "limit", "3")
                    : list(userB, "limit", "3", "beforeId", beforeId));
            collected.addAll(page.ids());
            beforeId = page.nextBeforeId();
            pages++;
            insertSent(100 + pages, ROOM_101, userA);
        }
        while (beforeId != null);

        assertThat(pages).isEqualTo(4);
        assertThat(collected).isEqualTo(expected);
    }

    @Test
    void exactlyFullLastPageHasNoNextBeforeId() throws Exception {
        insertSent(1, ROOM_101, userA);
        insertSent(2, ROOM_101, userA);

        assertThat(page(list(userA, "limit", "2")).nextBeforeId()).isNull();
        Page first = page(list(userA, "limit", "1"));
        assertThat(first.nextBeforeId()).isEqualTo("2");
        assertThat(page(list(userA, "limit", "1", "beforeId", "2")).nextBeforeId()).isNull();
    }

    @Test
    void defaultLimitIs50AndMaximumIs100() throws Exception {
        for (int id = 1; id <= 101; id++) {
            insertSent(id, ROOM_101, userA);
        }

        assertThat(page(list(userA)).items()).hasSize(50);
        Page max = page(list(userA, "limit", "100"));
        assertThat(max.items()).hasSize(100);
        assertThat(page(list(userA, "limit", "100", "beforeId", max.nextBeforeId())).ids()).containsExactly("1");
    }

    @Test
    void invalidParametersReturn400() throws Exception {
        for (String limit : List.of("0", "-1", "101", "99999999999", "abc", "1.5", "", "0x10", "05")) {
            assertError(list(userA, "limit", limit), 400, "INVALID_REQUEST");
        }
        for (String id : List.of("0", "-1", "abc", "1.5", "", "01", "1".repeat(65))) {
            assertError(list(userA, "beforeId", id), 400, "INVALID_REQUEST");
            assertError(list(userA, "conversationId", id), 400, "INVALID_REQUEST");
        }
    }

    @Test
    void missingInvalidAndRevokedTokensReturn401() throws Exception {
        assertError(send(get("/api/v1/attachments")), 401, "AUTH_TOKEN_INVALID");
        assertError(list(new Member(userA.id(), "not-a-jwt")), 401, "AUTH_TOKEN_INVALID");

        jdbc.update("UPDATE auth_sessions SET revoked_at = CURRENT_TIMESTAMP WHERE user_id = ?", userA.id());
        assertError(list(userA), 401, "SESSION_REVOKED");
    }

    @Test
    void userIdFromClientIsIgnoredAndLockedAccountIsDenied() throws Exception {
        insertSent(1, ROOM_101, userA);
        assertThat(page(list(userC, "userId", userA.id().toString())).ids()).isEmpty();

        jdbc.update("UPDATE users SET status = 'LOCKED' WHERE id = ?", userA.id());
        assertError(list(userA), 403, "ACCESS_DENIED");
    }

    private Member createMember() {
        User user = TestAccounts.create(users, passwordEncoder, "STUDENT", "ACTIVE").user();
        Instant now = Instant.now();
        JwtClaimsSet claims = JwtClaimsSet.builder()
            .subject(user.getId().toString())
            .claim("sid", TestSessions.create(jdbc, user.getId()))
            .issuedAt(now)
            .expiresAt(now.plusSeconds(300))
            .build();
        String token = jwtEncoder.encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), claims))
            .getTokenValue();
        return new Member(user.getId(), token);
    }

    private void insertRoom(long id, String type, Member... members) {
        jdbc.update("INSERT INTO conversations (id, name, type) VALUES (?, ?, ?)", id, "Phòng " + id, type);
        for (Member member : members) {
            jdbc.update("INSERT INTO conversation_members (conversation_id, user_id) VALUES (?, ?)", id, member.id());
        }
    }

    private void insertAttachment(long id, long roomId, Member uploader, String kind, String fileName) {
        jdbc.update("INSERT INTO attachments (id, conversation_id, uploader_id, kind, original_filename, extension, "
                + "content_type, size_bytes, storage_key) VALUES (?, ?, ?, ?, ?, ?, ?, 1234, ?)", id, roomId,
                uploader.id(), kind, fileName, kind.equals("IMAGE") ? "png" : "pdf",
                kind.equals("IMAGE") ? "image/png" : "application/pdf", "bi-mat/" + id);
    }

    private void insertSent(long id, long roomId, Member uploader) {
        insertAttachment(id, roomId, uploader, "IMAGE", "tep-" + id + ".png");
        sendTag(roomId, uploader, "image", id);
    }

    private String sendTag(long roomId, Member sender, String type, long attachmentId) {
        return sendText(roomId, sender, "[uth-attachment:" + type + "|id=" + attachmentId + "|name=x]");
    }

    private String sendText(long roomId, Member sender, String text) {
        String messageId = UUID.randomUUID().toString();
        jdbc.update("UPDATE conversations SET last_seq = last_seq + 1 WHERE id = ?", roomId);
        jdbc.update("INSERT INTO messages (client_msg_id, conversation_id, sender_id, content, seq) "
                + "SELECT ?, id, ?, ?, last_seq FROM conversations WHERE id = ?", messageId, sender.id(), text, roomId);
        return messageId;
    }

    private MockHttpServletResponse list(Member reader, String... params) throws Exception {
        MockHttpServletRequestBuilder request = get("/api/v1/attachments")
            .header("Authorization", "Bearer " + reader.token());
        for (int i = 0; i < params.length; i += 2) {
            request.param(params[i], params[i + 1]);
        }
        return send(request);
    }

    private MockHttpServletResponse send(MockHttpServletRequestBuilder request) throws Exception {
        return mvc.perform(request).andReturn().getResponse();
    }

    private Map<String, Object> parse(MockHttpServletResponse response) throws Exception {
        return json.readValue(response.getContentAsString(StandardCharsets.UTF_8), new TypeReference<>() {
        });
    }

    private Page page(MockHttpServletResponse response) throws Exception {
        assertThat(response.getStatus()).isEqualTo(200);
        return json.readValue(response.getContentAsString(StandardCharsets.UTF_8), Page.class);
    }

    private void assertError(MockHttpServletResponse response, int status, String code) throws Exception {
        assertThat(response.getStatus()).isEqualTo(status);
        assertThat(response.getHeader("Cache-Control")).contains("no-store");
        assertThat(parse(response)).containsKeys("code", "message", "requestId").containsEntry("code", code);
    }
}
