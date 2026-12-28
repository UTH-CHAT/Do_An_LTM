package vn.edu.uth.chat.conversation;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.support.KeyHolder;
import org.springframework.web.server.ResponseStatusException;

import vn.edu.uth.chat.conversation.ConversationDtos.CreateGroupRequest;

class ConversationGroupServiceTest {

	private JdbcTemplate jdbcTemplate;
	private ConversationListService conversationListService;
	private ConversationGroupService service;

	@BeforeEach
	void setUp() {
		jdbcTemplate = mock(JdbcTemplate.class);
		conversationListService = mock(ConversationListService.class);
		service = new ConversationGroupService(jdbcTemplate, conversationListService);
	}

	@Test
	void createGroup_withABC_returnsConversationSummary() {
		when(jdbcTemplate.queryForObject(anyString(), eq(Integer.class), any())).thenReturn(1);
		when(jdbcTemplate.update(any(), any(KeyHolder.class))).thenAnswer(inv -> {
			KeyHolder kh = inv.getArgument(1);
			kh.getKeyList().add(Map.of("GENERATED_KEY", 10L));
			return 1;
		});

		ConversationSummary expected = new ConversationSummary("10", "Team ABC", "GROUP", List.of(), null, 0L);
		when(conversationListService.getSummaryForUser(10L, 1L)).thenReturn(expected);

		ConversationSummary result = service.createGroup(1L, new CreateGroupRequest("Team ABC", List.of("2", "3")));

		assertEquals("10", result.id());
		assertEquals("GROUP", result.type());
		assertEquals(0L, result.unreadCount());
	}

	@Test
	@SuppressWarnings("unchecked")
	void leaveGroup_nonMember_throws403() {
		when(jdbcTemplate.query(anyString(), any(RowMapper.class), any())).thenReturn(List.of("GROUP"));
		when(jdbcTemplate.update(anyString(), any(), any())).thenReturn(0);

		ResponseStatusException ex = assertThrows(
			ResponseStatusException.class,
			() -> service.leaveGroup(99L, "10")
		);
		assertEquals(HttpStatus.FORBIDDEN, ex.getStatusCode());
		verify(jdbcTemplate).update(
			"DELETE FROM conversation_members WHERE conversation_id = ? AND user_id = ?",
			10L,
			99L
		);
	}
}