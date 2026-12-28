package vn.edu.uth.chat.conversation;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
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

    public Long getCurrentUserId(String username) {
        List<Long> ids = jdbcTemplate.queryForList(
            "SELECT id FROM users WHERE username = ?",
            Long.class,
            username
        );
        if (ids.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "User not found");
        }
        return ids.get(0);
    }

    private Long nextConversationId() {
        Long maxId = jdbcTemplate.queryForObject(
            "SELECT COALESCE(MAX(id), 0) FROM conversations",
            Long.class
        );
        return (maxId == null ? 0L : maxId) + 1L;
    }

    private boolean userExists(Long userId) {
        Integer count = jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM users WHERE id = ? AND status = 'ACTIVE'",
            Integer.class,
            userId
        );
        return count != null && count > 0;
    }

    private boolean isMember(Long conversationId, Long userId) {
        Integer count = jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM conversation_members WHERE conversation_id = ? AND user_id = ?",
            Integer.class,
            conversationId,
            userId
        );
        return count != null && count > 0;
    }

    private String getConversationType(Long conversationId) {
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

    public ConversationDetailResponse getConversationDetail(Long conversationId) {
        List<ConversationDetailResponse> convs = jdbcTemplate.query(
            "SELECT id, name, type, created_at FROM conversations WHERE id = ?",
            (rs, rowNum) -> {
                Timestamp ts = rs.getTimestamp("created_at");
                return new ConversationDetailResponse(
                    rs.getLong("id"),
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
                rs.getLong("id"),
                rs.getString("username"),
                rs.getString("display_name")
            ),
            conversationId
        );

        ConversationDetailResponse base = convs.get(0);
        return new ConversationDetailResponse(base.id(), base.name(), base.type(), base.createdAt(), members);
    }

    @Transactional
    public DirectResult createOrGetDirect(Long currentUserId, Long targetUserId) {
        if (currentUserId.equals(targetUserId)) {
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

        Long newId = nextConversationId();
        jdbcTemplate.update(
            "INSERT INTO conversations (id, name, type) VALUES (?, NULL, 'DIRECT')",
            newId
        );
        jdbcTemplate.update(
            "INSERT INTO conversation_members (conversation_id, user_id) VALUES (?, ?)",
            newId, currentUserId
        );
        jdbcTemplate.update(
            "INSERT INTO conversation_members (conversation_id, user_id) VALUES (?, ?)",
            newId, targetUserId
        );

        return new DirectResult(getConversationDetail(newId), true);
    }

    @Transactional
    public ConversationDetailResponse createGroup(Long currentUserId, String rawName, List<Long> memberIds) {
        String name = rawName.trim();
        if (name.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Group name must not be blank");
        }

        Set<Long> uniqueMembers = new LinkedHashSet<>();
        uniqueMembers.add(currentUserId);
        if (memberIds != null) {
            uniqueMembers.addAll(memberIds);
        }

        for (Long uid : uniqueMembers) {
            if (!userExists(uid)) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "User not found: " + uid);
            }
        }

        Long newId = nextConversationId();
        jdbcTemplate.update(
            "INSERT INTO conversations (id, name, type) VALUES (?, ?, 'GROUP')",
            newId, name
        );

        for (Long uid : uniqueMembers) {
            jdbcTemplate.update(
                "INSERT INTO conversation_members (conversation_id, user_id) VALUES (?, ?)",
                newId, uid
            );
        }

        return getConversationDetail(newId);
    }

    @Transactional
    public ConversationDetailResponse addMembers(Long currentUserId, Long conversationId, List<Long> userIds) {
        String type = getConversationType(conversationId);
        if (!"GROUP".equalsIgnoreCase(type)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Cannot add members to a DIRECT conversation");
        }
        if (!isMember(conversationId, currentUserId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "You are not a member of this group");
        }

        Set<Long> uniqueIds = new LinkedHashSet<>(userIds);
        for (Long uid : uniqueIds) {
            if (!userExists(uid)) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "User not found: " + uid);
            }
            if (!isMember(conversationId, uid)) {
                jdbcTemplate.update(
                    "INSERT INTO conversation_members (conversation_id, user_id) VALUES (?, ?)",
                    conversationId, uid
                );
            }
        }

        return getConversationDetail(conversationId);
    }

    @Transactional
    public void leaveGroup(Long currentUserId, Long conversationId) {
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
