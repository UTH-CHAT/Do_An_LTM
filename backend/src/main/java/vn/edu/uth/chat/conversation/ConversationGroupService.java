package vn.edu.uth.chat.conversation;

import java.sql.PreparedStatement;
import java.sql.Statement;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Objects;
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

    private long parseId(String rawId, String fieldName) {
        if (rawId == null || rawId.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid " + fieldName);
        }
        try {
            return Long.parseLong(rawId.trim());
        } catch (NumberFormatException ex) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid " + fieldName + ": " + rawId);
        }
    }

    private boolean userExists(long userId) {
        Integer count = jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM users WHERE id = ? AND status = 'ACTIVE'",
            Integer.class,
            userId
        );
        return count != null && count > 0;
    }

    private boolean isMember(long conversationId, long userId) {
        Integer count = jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM conversation_members WHERE conversation_id = ? AND user_id = ?",
            Integer.class,
            conversationId,
            userId
        );
        return count != null && count > 0;
    }

    private String getConversationType(long conversationId) {
        List<String> types = jdbcTemplate.queryForList(
            "SELECT type FROM conversations WHERE id = ?",
            String.class,
            conversationId
        );
        if (types.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Conversation not found");
        }
        return types.get(0);
    }

    private long getConversationLastSeq(long conversationId) {
        Long lastSeq = jdbcTemplate.queryForObject(
            "SELECT COALESCE(last_seq, 0) FROM conversations WHERE id = ?",
            Long.class,
            conversationId
        );
        return lastSeq == null ? 0L : lastSeq;
    }

    public ConversationDetailResponse getConversationDetail(long conversationId) {
        List<ConversationDetailResponse> convs = jdbcTemplate.query(
            "SELECT id, name, type, created_at FROM conversations WHERE id = ?",
            (rs, rowNum) -> {
                Timestamp ts = rs.getTimestamp("created_at");
                return new ConversationDetailResponse(
                    String.valueOf(rs.getLong("id")),
                    rs.getString("name"),
                    rs.getString("type"),
                    ts != null ? ts.toInstant() : Instant.now(),
                    List.of()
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

        ConversationDetailResponse base = convs.get(0);
        return new ConversationDetailResponse(base.id(), base.name(), base.type(), base.createdAt(), members);
    }

    private long insertConversation(String name, String type) {
        KeyHolder keyHolder = new GeneratedKeyHolder();
        jdbcTemplate.update(connection -> {
            PreparedStatement ps = connection.prepareStatement(
                "INSERT INTO conversations (name, type) VALUES (?, ?)",
                Statement.RETURN_GENERATED_KEYS
            );
            if (name == null) {
                ps.setNull(1, java.sql.Types.VARCHAR);
            } else {
                ps.setString(1, name);
            }
            ps.setString(2, type);
            return ps;
        }, keyHolder);
        return Objects.requireNonNull(keyHolder.getKey()).longValue();
    }

    @Transactional
    public DirectResult createOrGetDirect(String currentUserIdRaw, String targetUserIdRaw) {
        long currentUserId = parseId(currentUserIdRaw, "userId");
        long targetUserId = parseId(targetUserIdRaw, "targetUserId");

        if (!userExists(currentUserId)) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "User not found");
        }
        if (currentUserId == targetUserId) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Cannot create direct chat with yourself");
        }
        if (!userExists(targetUserId)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Target user not found");
        }

        List<Long> existing = jdbcTemplate.queryForList(
            """
            SELECT c.id
            FROM conversations c
            JOIN conversation_members m1 ON m1.conversation_id = c.id AND m1.user_id = ?
            JOIN conversation_members m2 ON m2.conversation_id = c.id AND m2.user_id = ?
            WHERE c.type = 'DIRECT'
            LIMIT 1
            """,
            Long.class,
            currentUserId,
            targetUserId
        );

        if (!existing.isEmpty()) {
            return new DirectResult(getConversationDetail(existing.get(0)), false);
        }

        long newId = insertConversation(null, "DIRECT");
        jdbcTemplate.update(
            "INSERT INTO conversation_members (conversation_id, user_id, last_read_seq) VALUES (?, ?, 0)",
            newId, currentUserId
        );
        jdbcTemplate.update(
            "INSERT INTO conversation_members (conversation_id, user_id, last_read_seq) VALUES (?, ?, 0)",
            newId, targetUserId
        );

        return new DirectResult(getConversationDetail(newId), true);
    }

    @Transactional
    public ConversationDetailResponse createGroup(String currentUserIdRaw, String rawName, List<String> memberIds) {
        long currentUserId = parseId(currentUserIdRaw, "userId");
        if (!userExists(currentUserId)) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "User not found");
        }
        String name = rawName.trim();
        if (name.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Group name must not be blank");
        }

        Set<Long> uniqueMembers = new LinkedHashSet<>();
        uniqueMembers.add(currentUserId);
        if (memberIds != null) {
            for (String mid : memberIds) {
                uniqueMembers.add(parseId(mid, "memberId"));
            }
        }

        for (long uid : uniqueMembers) {
            if (!userExists(uid)) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "User not found: " + uid);
            }
        }

        long newId = insertConversation(name, "GROUP");
        for (long uid : uniqueMembers) {
            jdbcTemplate.update(
                "INSERT INTO conversation_members (conversation_id, user_id, last_read_seq) VALUES (?, ?, 0)",
                newId, uid
            );
        }

        return getConversationDetail(newId);
    }

    @Transactional
    public ConversationDetailResponse addMembers(String currentUserIdRaw, String conversationIdRaw, List<String> userIds) {
        long currentUserId = parseId(currentUserIdRaw, "userId");
        long conversationId = parseId(conversationIdRaw, "conversationId");

        String type = getConversationType(conversationId);
        if (!"GROUP".equalsIgnoreCase(type)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Cannot add members to a DIRECT conversation");
        }
        if (!isMember(conversationId, currentUserId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "You are not a member of this group");
        }

        long currentLastSeq = getConversationLastSeq(conversationId);
        Set<Long> uniqueIds = new LinkedHashSet<>();
        for (String rawUid : userIds) {
            uniqueIds.add(parseId(rawUid, "userId"));
        }

        for (long uid : uniqueIds) {
            if (!userExists(uid)) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "User not found: " + uid);
            }
            if (!isMember(conversationId, uid)) {
                jdbcTemplate.update(
                    "INSERT INTO conversation_members (conversation_id, user_id, last_read_seq) VALUES (?, ?, ?)",
                    conversationId, uid, currentLastSeq
                );
            }
        }

        return getConversationDetail(conversationId);
    }

    @Transactional
    public void leaveGroup(String currentUserIdRaw, String conversationIdRaw) {
        long currentUserId = parseId(currentUserIdRaw, "userId");
        long conversationId = parseId(conversationIdRaw, "conversationId");

        String type = getConversationType(conversationId);
        if (!"GROUP".equalsIgnoreCase(type)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Cannot leave a DIRECT conversation");
        }
        if (!isMember(conversationId, currentUserId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "You are not a member of this group");
        }

        jdbcTemplate.update(
            "DELETE FROM conversation_members WHERE conversation_id = ? AND user_id = ?",
            conversationId, currentUserId
        );
    }

    public record DirectResult(ConversationDetailResponse conversation, boolean created) {}
}
