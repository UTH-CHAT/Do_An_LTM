package vn.edu.uth.chat.conversation;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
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
        when(jdbcTemplate.queryForObject(contains("FROM users"), eq(Integer.class), anyString()))
            .thenReturn(1);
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
            )
        );
        when(jdbcTemplate.query(contains("FROM conversations"), any(RowMapper.class), eq("10")))
            .thenReturn(List.of(new ConversationDetailResponse("10", "Nhom LTM", "GROUP", null, List.of())));
        when(jdbcTemplate.query(contains("FROM conversation_members"), any(RowMapper.class), eq("10")))
            .thenReturn(expectedDetail.members());

        ConversationDetailResponse result = service.createGroup("1", "Nhom LTM", List.of("2", "3"));

        assertEquals("10", result.id());
        assertEquals("GROUP", result.type());
        assertEquals(3, result.members().size());
    }

    @Test
    void nonMember_addMembersOrLeave_throws403Forbidden() {
        when(jdbcTemplate.queryForList(contains("SELECT type FROM conversations"), eq(String.class), eq("10")))
            .thenReturn(List.of("GROUP"));
        when(jdbcTemplate.queryForObject(contains("FROM conversation_members"), eq(Integer.class), eq("10"), eq("99")))
            .thenReturn(0);

        ResponseStatusException addEx = assertThrows(
            ResponseStatusException.class,
            () -> service.addMembers("99", "10", List.of("4"))
        );
        assertEquals(HttpStatus.FORBIDDEN, addEx.getStatusCode());

        ResponseStatusException leaveEx = assertThrows(
            ResponseStatusException.class,
            () -> service.leaveGroup("99", "10")
        );
        assertEquals(HttpStatus.FORBIDDEN, leaveEx.getStatusCode());
    }

    @Test
    @SuppressWarnings("unchecked")
    void createDirect_calledTwice_returnsSameConversation() {
        when(jdbcTemplate.queryForObject(contains("FROM users"), eq(Integer.class), anyString()))
            .thenReturn(1);
        when(jdbcTemplate.update(any(PreparedStatementCreator.class), any(KeyHolder.class)))
            .thenAnswer(invocation -> {
                KeyHolder keyHolder = invocation.getArgument(1);
                keyHolder.getKeyList().add(Map.of("GENERATED_KEY", 20L));
                return 1;
            });

        when(jdbcTemplate.queryForList(contains("WHERE c.type = 'DIRECT'"), eq(String.class), eq("1"), eq("2")))
            .thenReturn(List.of())
            .thenReturn(List.of("20"));

        when(jdbcTemplate.query(contains("FROM conversations"), any(RowMapper.class), eq("20")))
            .thenReturn(List.of(new ConversationDetailResponse("20", null, "DIRECT", null, List.of())));
        when(jdbcTemplate.query(contains("FROM conversation_members"), any(RowMapper.class), eq("20")))
            .thenReturn(List.of(
                new MemberSummary("1", "u1", "A"),
                new MemberSummary("2", "u2", "B")
            ));

        var first = service.createOrGetDirect("1", "2");
        var second = service.createOrGetDirect("1", "2");

        assertTrue(first.created());
        assertFalse(second.created());
        assertEquals(first.conversation().id(), second.conversation().id());
    }

    @Test
    void leaveGroup_asMember_deletesMemberFromConversation() {
        when(jdbcTemplate.queryForList(contains("SELECT type FROM conversations"), eq(String.class), eq("10")))
            .thenReturn(List.of("GROUP"));
        when(jdbcTemplate.queryForObject(contains("FROM conversation_members"), eq(Integer.class), eq("10"), eq("1")))
            .thenReturn(1);

        service.leaveGroup("1", "10");

        verify(jdbcTemplate).update(
            contains("DELETE FROM conversation_members"),
            eq("10"),
            eq("1")
        );
    }
}
