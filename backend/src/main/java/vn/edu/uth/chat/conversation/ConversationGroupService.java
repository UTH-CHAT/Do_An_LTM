package vn.edu.uth.chat.conversation;

import java.sql.PreparedStatement;
import java.sql.Statement;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.jdbc.support.KeyHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import vn.edu.uth.chat.conversation.ConversationDtos.ConversationDetailResponse;
import vn.edu.uth.chat.conversation.ConversationDtos.MemberSummary;

@Service
public class ConversationGroupService {

    private final JdbcTemplate jdbcTemplate;

    public ConversationGroupService(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    public record DirectResult(ConversationDetailResponse conversation, boolean created) {}

    private long parseId(String rawId, String fieldName) {
        try {
            return Long.parseLong(rawId);
        } catch (NumberFormatException ex) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid " + fieldName);
        }
    }

    private long getConversationLastSeq(long conversationId) {
        Long lastSeq = jdbcTemplate.queryForObject(
            "SELECT COALESCE(MAX(seq), 0) FROM messages WHERE conversation_id = ?",
            Long.class,
            conversationId
        );
        return lastSeq == null ? 0L : lastSeq;
    }

    @Transactional
    public DirectResult createOrGetDirect(long currentUserId, String targetUserIdRaw) {
        long targetUserId = parseId(targetUserIdRaw, "targetUserId");
        if (targetUserId == currentUserId) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Cannot create direct chat with yourself");
        }

        Integer userExists = jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM users WHERE id = ? AND status = 'ACTIVE'",
            Integer.class,
            targetUserId
        );
        if (userExists == null || userExists == 0) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Target user not found");
        }

        List<Long> existing = jdbcTemplate.query(
            """
            SELECT c.id
            FROM conversations c
            JOIN conversation_members m1 ON m1.conversation_id = c.id AND m1.user_id = ?
            JOIN conversation_members m2 ON m2.conversation_id = c.id AND m2.user_id = ?
            WHERE c.type = 'DIRECT'
            LIMIT 1
            """,
            (rs, rowNum) -> rs.getLong("id"),
            currentUserId,
            targetUserId
        );
        if (!existing.isEmpty()) {
            return new DirectResult(getConversationDetail(existing.get(0), currentUserId), false);
        }

        KeyHolder keyHolder = new GeneratedKeyHolder();
        jdbcTemplate.update(con -> {
            PreparedStatement ps = con.prepareStatement(
                "INSERT INTO conversations (name, type, created_by) VALUES (?, 'DIRECT', ?)",
                Statement.RETURN_GENERATED_KEYS
            );
            ps.setString(1, null);
            ps.setLong(2, currentUserId);
            return ps;
        }, keyHolder);

        Number key = keyHolder.getKey();
        if (key == null) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Failed to create conversation");
        }
        long newId = key.longValue();

        jdbcTemplate.update(
            "INSERT INTO conversation_members (conversation_id, user_id, role, last_read_seq) VALUES (?, ?, 'MEMBER', 0)",
            newId,
            currentUserId
        );
        jdbcTemplate.update(
            "INSERT INTO conversation_members (conversation_id, user_id, role, last_read_seq) VALUES (?, ?, 'MEMBER', 0)",
            newId,
            targetUserId
        );

        return new DirectResult(getConversationDetail(newId, currentUserId), true);
    }

    @Transactional
    public ConversationDetailResponse createGroup(long currentUserId, String name, List<String> memberIdsRaw) {
        if (name == null || name.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Group name must not be blank");
        }

        Set<Long> memberIds = new LinkedHashSet<>();
        memberIds.add(currentUserId);
        if (memberIdsRaw != null) {
            for (String raw : memberIdsRaw) {
                memberIds.add(parseId(raw, "memberId"));
            }
        }

        KeyHolder keyHolder = new GeneratedKeyHolder();
        jdbcTemplate.update(con -> {
            PreparedStatement ps = con.prepareStatement(
                "INSERT INTO conversations (name, type, created_by) VALUES (?, 'GROUP', ?)",
                Statement.RETURN_GENERATED_KEYS
            );
            ps.setString(1, name.trim());
            ps.setLong(2, currentUserId);
            return ps;
        }, keyHolder);

        Number key = keyHolder.getKey();
        if (key == null) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Failed to create group");
        }
        long newId = key.longValue();

        for (long uid : memberIds) {
            String role = (uid == currentUserId) ? "OWNER" : "MEMBER";
            jdbcTemplate.update(
                "INSERT INTO conversation_members (conversation_id, user_id, role, last_read_seq) VALUES (?, ?, ?, 0)",
                newId,
                uid,
                role
            );
        }

        return getConversationDetail(newId, currentUserId);
    }

    @Transactional
    public ConversationDetailResponse addMembers(long currentUserId, String conversationIdRaw, List<String> userIdsRaw) {
        long conversationId = parseId(conversationIdRaw, "conversationId");

        List<String> types = jdbcTemplate.query(
            "SELECT type FROM conversations WHERE id = ?",
            (rs, rowNum) -> rs.getString("type"),
            conversationId
        );
        if (types.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Conversation not found");
        }
        if (!"GROUP".equals(types.get(0))) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Cannot add members to a DIRECT conversation");
        }

        Integer isMember = jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM conversation_members WHERE conversation_id = ? AND user_id = ?",
            Integer.class,
            conversationId,
            currentUserId
        );
        if (isMember == null || isMember == 0) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Not a member of this group");
        }

        long lastSeq = getConversationLastSeq(conversationId);
        List<Long> newUserIds = new ArrayList<>();
        for (String raw : userIdsRaw) {
            newUserIds.add(parseId(raw, "userId"));
        }

        for (long uid : newUserIds) {
            Integer alreadyIn = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM conversation_members WHERE conversation_id = ? AND user_id = ?",
                Integer.class,
                conversationId,
                uid
            );
            if (alreadyIn == null || alreadyIn == 0) {
                jdbcTemplate.update(
                    "INSERT INTO conversation_members (conversation_id, user_id, role, last_read_seq) VALUES (?, ?, 'MEMBER', ?)",
                    conversationId,
                    uid,
                    lastSeq
                );
            }
        }

        return getConversationDetail(conversationId, currentUserId);
    }

    @Transactional
    public void leaveGroup(long currentUserId, String conversationIdRaw) {
        long conversationId = parseId(conversationIdRaw, "conversationId");

        List<String> types = jdbcTemplate.query(
            "SELECT type FROM conversations WHERE id = ?",
            (rs, rowNum) -> rs.getString("type"),
            conversationId
        );
        if (types.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Conversation not found");
        }
        if (!"GROUP".equals(types.get(0))) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Cannot leave a DIRECT conversation");
        }

        int deleted = jdbcTemplate.update(
            "DELETE FROM conversation_members WHERE conversation_id = ? AND user_id = ?",
            conversationId,
            currentUserId
        );
        if (deleted == 0) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Not a member of this group");
        }
    }

    public ConversationDetailResponse getConversationDetail(long conversationId, long currentUserId) {
        List<ConversationDetailResponse> convs = jdbcTemplate.query(
            "SELECT id, name, type, created_at FROM conversations WHERE id = ?",
            (rs, rowNum) -> {
                Timestamp ts = rs.getTimestamp("created_at");
                return new ConversationDetailResponse(
                    String.valueOf(rs.getLong("id")),
                    rs.getString("name"),
                    rs.getString("type"),
                    ts != null ? ts.toInstant() : Instant.now(),
                    List.of(),
                    null,
                    0L,
                    0L
                );
            },
            conversationId
        );
        if (convs.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Conversation not found");
        }

        List<MemberSummary> members = jdbcTemplate.query(
            """
            SELECT u.id, u.username, u.display_name
            FROM conversation_members cm
            JOIN users u ON u.id = cm.user_id
            WHERE cm.conversation_id = ?
            ORDER BY cm.joined_at ASC
            """,
            (rs, rowNum) -> new MemberSummary(
                String.valueOf(rs.getLong("id")),
                rs.getString("username"),
                rs.getString("display_name")
            ),
            conversationId
        );

        Long lastReadSeqObj = jdbcTemplate.queryForObject(
            "SELECT COALESCE(last_read_seq, 0) FROM conversation_members WHERE conversation_id = ? AND user_id = ?",
            Long.class,
            conversationId,
            currentUserId
        );
        long lastReadSeq = lastReadSeqObj == null ? 0L : lastReadSeqObj;

        long lastSeq = getConversationLastSeq(conversationId);
        long unreadCount = Math.max(0L, lastSeq - lastReadSeq);

        ConversationDetailResponse base = convs.get(0);
        return new ConversationDetailResponse(
            base.id(),
            base.name(),
            base.type(),
            base.createdAt(),
            members,
            null,
            unreadCount,
            lastReadSeq
        );
    }
}