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

    private boolean userExists(String userId) {
        Integer count = jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM users WHERE CAST(id AS CHAR) = ? AND status = 'ACTIVE'",
            Integer.class,
            userId
        );
        return count != null && count > 0;
    }

    private boolean isMember(String conversationId, String userId) {
        Integer count = jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM conversation_members WHERE CAST(conversation_id AS CHAR) = ? AND CAST(user_id AS CHAR) = ?",
            Integer.class,
            conversationId,
            userId
        );
        return count != null && count > 0;
    }

    private String getConversationType(String conversationId) {
        List<String> types = jdbcTemplate.queryForList(
            "SELECT type FROM conversations WHERE CAST(id AS CHAR) = ?",
            String.class,
            conversationId
        );
        if (types.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Conversation not found");
        }
        return types.get(0);
    }

    private long getConversationLastSeq(String conversationId) {
        Long lastSeq = jdbcTemplate.queryForObject(
            "SELECT COALESCE(last_seq, 0) FROM conversations WHERE CAST(id AS CHAR) = ?",
            Long.class,
            conversationId
        );
        return lastSeq == null ? 0L : lastSeq;
    }

    public ConversationDetailResponse getConversationDetail(String conversationId) {
        List<ConversationDetailResponse> convs = jdbcTemplate.query(
            "SELECT id, name, type, created_at FROM conversations WHERE CAST(id AS CHAR) = ?",
            (rs, rowNum) -> {
                Timestamp ts = rs.getTimestamp("created_at");
                return new ConversationDetailResponse(
                    rs.getString("id"),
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
            WHERE CAST(cm.conversation_id AS CHAR) = ?
            ORDER BY cm.joined_at ASC
            """,
            (rs, rowNum) -> new MemberSummary(
                rs.getString("id"),
                rs.getString("username"),
                rs.getString("display_name")
            ),
            conversationId
        );

        ConversationDetailResponse base = convs.get(0);
        return new ConversationDetailResponse(base.id(), base.name(), base.type(), base.createdAt(), members);
    }

    private String insertConversation(String name, String type) {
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
        return String.valueOf(Objects.requireNonNull(keyHolder.getKey()).longValue());
    }

    @Transactional
    public DirectResult createOrGetDirect(String currentUserId, String targetUserId) {
        if (!userExists(currentUserId)) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "User not found");
        }
        if (currentUserId.equals(targetUserId)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Cannot create direct chat with yourself");
        }
        if (!userExists(targetUserId)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Target user not found");
        }

        List<String> existing = jdbcTemplate.queryForList(
            """
            SELECT CAST(c.id AS CHAR)
            FROM conversations c
            JOIN conversation_members m1 ON m1.conversation_id = c.id AND CAST(m1.user_id AS CHAR) = ?
            JOIN conversation_members m2 ON m2.conversation_id = c.id AND CAST(m2.user_id AS CHAR) = ?
            WHERE c.type = 'DIRECT'
            LIMIT 1
            """,
            String.class,
            currentUserId,
            targetUserId
        );

        if (!existing.isEmpty()) {
            return new DirectResult(getConversationDetail(existing.get(0)), false);
        }

        String newId = insertConversation(null, "DIRECT");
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
    public ConversationDetailResponse createGroup(String currentUserId, String rawName, List<String> memberIds) {
        if (!userExists(currentUserId)) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "User not found");
        }
        String name = rawName.trim();
        if (name.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Group name must not be blank");
        }

        Set<String> uniqueMembers = new LinkedHashSet<>();
        uniqueMembers.add(currentUserId);
        if (memberIds != null) {
            uniqueMembers.addAll(memberIds);
        }

        for (String uid : uniqueMembers) {
            if (!userExists(uid)) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "User not found: " + uid);
            }
        }

        String newId = insertConversation(name, "GROUP");
        for (String uid : uniqueMembers) {
            jdbcTemplate.update(
                "INSERT INTO conversation_members (conversation_id, user_id, last_read_seq) VALUES (?, ?, 0)",
                newId, uid
            );
        }

        return getConversationDetail(newId);
    }

    @Transactional
    public ConversationDetailResponse addMembers(String currentUserId, String conversationId, List<String> userIds) {
        String type = getConversationType(conversationId);
        if (!"GROUP".equalsIgnoreCase(type)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Cannot add members to a DIRECT conversation");
        }
        if (!isMember(conversationId, currentUserId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "You are not a member of this group");
        }

        long currentLastSeq = getConversationLastSeq(conversationId);
        Set<String> uniqueIds = new LinkedHashSet<>(userIds);
        for (String uid : uniqueIds) {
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
    public void leaveGroup(String currentUserId, String conversationId) {
        String type = getConversationType(conversationId);
        if (!"GROUP".equalsIgnoreCase(type)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Cannot leave a DIRECT conversation");
        }
        if (!isMember(conversationId, currentUserId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "You are not a member of this group");
        }

        jdbcTemplate.update(
            "DELETE FROM conversation_members WHERE CAST(conversation_id AS CHAR) = ? AND CAST(user_id AS CHAR) = ?",
            conversationId, currentUserId
        );
    }

    public record DirectResult(ConversationDetailResponse conversation, boolean created) {}
}
