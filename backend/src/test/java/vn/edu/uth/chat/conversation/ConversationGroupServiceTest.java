package vn.edu.uth.chat.conversation;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.contains;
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
import org.springframework.jdbc.core.PreparedStatementCreator;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.support.KeyHolder;
import org.springframework.web.server.ResponseStatusException;
import vn.edu.uth.chat.conversation.ConversationDtos.ConversationDetailResponse;
import vn.edu.uth.chat.conversation.ConversationDtos.MemberSummary;

class ConversationGroupServiceTest {

    private JdbcTemplate jdbcTemplate;
    private ConversationGroupService service;

    @BeforeEach
    void setUp() {
        jdbcTemplate = mock(JdbcTemplate.class);
        service = new ConversationGroupService(jdbcTemplate);
    }

    @Test
    @SuppressWarnings("unchecked")
    void createGroup_withABC_createsGroupSuccessfully() {
        when(jdbcTemplate.update(any(PreparedStatementCreator.class), any(KeyHolder.class)))
            .thenAnswer(invocation -> {
                KeyHolder keyHolder = invocation.getArgument(1);
                keyHolder.getKeyList().add(Map.of("GENERATED_KEY", 10L));
                return 1;
            });

        ConversationDetailResponse expectedDetail = new ConversationDetailResponse(
            "10", "Nhom LTM", "GROUP", null,
            List.of(
                new MemberSummary("1", "u1", "A"),
                new MemberSummary("2", "u2", "B"),
                new MemberSummary("3", "u3", "C")
            ),
            null,
            0L,
            0L
        );
        when(jdbcTemplate.query(contains("FROM conversations"), any(RowMapper.class), eq(10L)))
            .thenReturn(List.of(new ConversationDetailResponse("10", "Nhom LTM", "GROUP", null, List.of(), null, 0L, 0L)));
        when(jdbcTemplate.query(contains("FROM conversation_members"), any(RowMapper.class), eq(10L)))
            .thenReturn(expectedDetail.members());
        when(jdbcTemplate.queryForObject(contains("last_read_seq"), eq(Long.class), eq(10L), eq(1L)))
            .thenReturn(0L);
        when(jdbcTemplate.queryForObject(contains("FROM messages"), eq(Long.class), eq(10L)))
            .thenReturn(0L);

        ConversationDetailResponse result = service.createGroup(1L, "Nhom LTM", List.of("2", "3"));

        assertEquals("10", result.id());
        assertEquals("GROUP", result.type());
        assertEquals(3, result.members().size());
        assertEquals(0L, result.unreadCount());
        assertEquals(0L, result.lastReadSeq());
    }

    @Test
    @SuppressWarnings("unchecked")
    void nonMember_addMembersOrLeave_throws403Forbidden() {
        when(jdbcTemplate.query(contains("SELECT type FROM conversations"), any(RowMapper.class), eq(10L)))
            .thenReturn(List.of("GROUP"));
        when(jdbcTemplate.queryForObject(contains("FROM conversation_members"), eq(Integer.class), eq(10L), eq(99L)))
            .thenReturn(0);
        when(jdbcTemplate.update(contains("DELETE FROM conversation_members"), eq(10L), eq(99L)))
            .thenReturn(0);

        ResponseStatusException addEx = assertThrows(
            ResponseStatusException.class,
            () -> service.addMembers(99L, "10", List.of("4"))
        );
        assertEquals(HttpStatus.FORBIDDEN, addEx.getStatusCode());

        ResponseStatusException leaveEx = assertThrows(
            ResponseStatusException.class,
            () -> service.leaveGroup(99L, "10")
        );
        assertEquals(HttpStatus.FORBIDDEN, leaveEx.getStatusCode());
    }

    @Test
    @SuppressWarnings("unchecked")
    void createDirect_calledTwice_returnsSameConversation() {
        when(jdbcTemplate.queryForObject(contains("FROM users"), eq(Integer.class), anyLong()))
            .thenReturn(1);
        when(jdbcTemplate.update(any(PreparedStatementCreator.class), any(KeyHolder.class)))
            .thenAnswer(invocation -> {
                KeyHolder keyHolder = invocation.getArgument(1);
                keyHolder.getKeyList().add(Map.of("GENERATED_KEY", 20L));
                return 1;
            });

        when(jdbcTemplate.query(contains("WHERE c.type = 'DIRECT'"), any(RowMapper.class), eq(1L), eq(2L)))
            .thenReturn(List.of())
            .thenReturn(List.of(20L));

        when(jdbcTemplate.query(contains("FROM conversations"), any(RowMapper.class), eq(20L)))
            .thenReturn(List.of(new ConversationDetailResponse("20", null, "DIRECT", null, List.of(), null, 0L, 0L)));
        when(jdbcTemplate.query(contains("FROM conversation_members"), any(RowMapper.class), eq(20L)))
            .thenReturn(List.of(
                new MemberSummary("1", "u1", "A"),
                new MemberSummary("2", "u2", "B")
            ));
        when(jdbcTemplate.queryForObject(contains("last_read_seq"), eq(Long.class), eq(20L), eq(1L)))
            .thenReturn(0L);
        when(jdbcTemplate.queryForObject(contains("FROM messages"), eq(Long.class), eq(20L)))
            .thenReturn(0L);

        var first = service.createOrGetDirect(1L, "2");
        var second = service.createOrGetDirect(1L, "2");

        assertTrue(first.created());
        assertFalse(second.created());
        assertEquals(first.conversation().id(), second.conversation().id());
    }

    @Test
    @SuppressWarnings("unchecked")
    void leaveGroup_asMember_deletesMemberFromConversation() {
        when(jdbcTemplate.query(contains("SELECT type FROM conversations"), any(RowMapper.class), eq(10L)))
            .thenReturn(List.of("GROUP"));
        when(jdbcTemplate.update(contains("DELETE FROM conversation_members"), eq(10L), eq(1L)))
            .thenReturn(1);

        service.leaveGroup(1L, "10");

        verify(jdbcTemplate).update(
            contains("DELETE FROM conversation_members"),
            eq(10L),
            eq(1L)
        );
    }
}