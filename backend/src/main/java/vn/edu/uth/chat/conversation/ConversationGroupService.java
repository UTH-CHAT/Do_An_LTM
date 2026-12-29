package vn.edu.uth.chat.conversation;

import java.sql.PreparedStatement;
import java.sql.Statement;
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

import vn.edu.uth.chat.conversation.ConversationDtos.AddMembersRequest;
import vn.edu.uth.chat.conversation.ConversationDtos.CreateDirectRequest;
import vn.edu.uth.chat.conversation.ConversationDtos.CreateGroupRequest;

@Service
public class ConversationGroupService {

	private final JdbcTemplate jdbcTemplate;
	private final ConversationListService conversationListService;

	public ConversationGroupService(
		JdbcTemplate jdbcTemplate,
		ConversationListService conversationListService
	) {
		this.jdbcTemplate = jdbcTemplate;
		this.conversationListService = conversationListService;
	}

	public record DirectResult(ConversationSummary conversation, boolean created) {}

	private long parseId(String rawId, String fieldName) {
		try {
			return Long.parseLong(rawId.trim());
		} catch (Exception ex) {
			throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid " + fieldName);
		}
	}

	private void ensureUserActive(long userId, String message) {
		Integer count = jdbcTemplate.queryForObject(
			"SELECT COUNT(*) FROM users WHERE id = ? AND status = 'ACTIVE'",
			Integer.class,
			userId
		);
		if (count == null || count == 0) {
			throw new ResponseStatusException(HttpStatus.NOT_FOUND, message);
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
	public DirectResult createOrGetDirect(long currentUserId, CreateDirectRequest request) {
		ensureUserActive(currentUserId, "Current user not found or inactive");
		long targetUserId = parseId(request.targetUserId(), "targetUserId");
		if (targetUserId == currentUserId) {
			throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Cannot create direct chat with yourself");
		}
		ensureUserActive(targetUserId, "Target user not found or inactive");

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
			return new DirectResult(
				conversationListService.getSummaryForUser(existing.get(0), currentUserId),
				false
			);
		}

		KeyHolder keyHolder = new GeneratedKeyHolder();
		jdbcTemplate.update(con -> {
			PreparedStatement ps = con.prepareStatement(
				"INSERT INTO conversations (name, type) VALUES (?, 'DIRECT')",
				Statement.RETURN_GENERATED_KEYS
			);
			ps.setString(1, null);
			return ps;
		}, keyHolder);

		Number key = keyHolder.getKey();
		if (key == null) {
			throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Failed to create conversation");
		}
		long newId = key.longValue();

		jdbcTemplate.update(
			"INSERT INTO conversation_members (conversation_id, user_id, last_read_seq) VALUES (?, ?, 0)",
			newId,
			currentUserId
		);
		jdbcTemplate.update(
			"INSERT INTO conversation_members (conversation_id, user_id, last_read_seq) VALUES (?, ?, 0)",
			newId,
			targetUserId
		);

		return new DirectResult(
			conversationListService.getSummaryForUser(newId, currentUserId),
			true
		);
	}

	@Transactional
	public ConversationSummary createGroup(long currentUserId, CreateGroupRequest request) {
		ensureUserActive(currentUserId, "Current user not found or inactive");

		Set<Long> memberIds = new LinkedHashSet<>();
		memberIds.add(currentUserId);
		if (request.memberIds() != null) {
			for (String raw : request.memberIds()) {
				long uid = parseId(raw, "memberId");
				if (uid != currentUserId) {
					ensureUserActive(uid, "User not found or inactive: " + uid);
				}
				memberIds.add(uid);
			}
		}

		KeyHolder keyHolder = new GeneratedKeyHolder();
		jdbcTemplate.update(con -> {
			PreparedStatement ps = con.prepareStatement(
				"INSERT INTO conversations (name, type) VALUES (?, 'GROUP')",
				Statement.RETURN_GENERATED_KEYS
			);
			ps.setString(1, request.name().trim());
			return ps;
		}, keyHolder);

		Number key = keyHolder.getKey();
		if (key == null) {
			throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Failed to create group");
		}
		long newId = key.longValue();

		for (long uid : memberIds) {
			jdbcTemplate.update(
				"INSERT INTO conversation_members (conversation_id, user_id, last_read_seq) VALUES (?, ?, 0)",
				newId,
				uid
			);
		}

		return conversationListService.getSummaryForUser(newId, currentUserId);
	}

	@Transactional
	public ConversationSummary addMembers(long currentUserId, String conversationIdRaw, AddMembersRequest request) {
		ensureUserActive(currentUserId, "Current user not found or inactive");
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

		List<Long> newUserIds = new ArrayList<>();
		for (String raw : request.userIds()) {
			long uid = parseId(raw, "userId");
			ensureUserActive(uid, "User not found or inactive: " + uid);
			newUserIds.add(uid);
		}

		long lastSeq = getConversationLastSeq(conversationId);
		for (long uid : newUserIds) {
			Integer alreadyIn = jdbcTemplate.queryForObject(
				"SELECT COUNT(*) FROM conversation_members WHERE conversation_id = ? AND user_id = ?",
				Integer.class,
				conversationId,
				uid
			);
			if (alreadyIn == null || alreadyIn == 0) {
				jdbcTemplate.update(
					"INSERT INTO conversation_members (conversation_id, user_id, last_read_seq) VALUES (?, ?, ?)",
					conversationId,
					uid,
					lastSeq
				);
			}
		}

		return conversationListService.getSummaryForUser(conversationId, currentUserId);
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
}