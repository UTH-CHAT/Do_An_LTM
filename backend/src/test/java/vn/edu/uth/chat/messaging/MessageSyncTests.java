package vn.edu.uth.chat.messaging;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;

import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.Limit;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;

import vn.edu.uth.chat.common.config.AppSecurityProperties;
import vn.edu.uth.chat.common.error.ApiException;
import vn.edu.uth.chat.common.error.ErrorCode;
import vn.edu.uth.chat.conversation.ConversationService;
import vn.edu.uth.chat.messaging.MessageCursor.Direction;
import vn.edu.uth.chat.user.UserService;

@ExtendWith(MockitoExtension.class)
class MessageSyncTests {

	private static final String TEST_JWT_SECRET = "test-secret-key-for-message-cursor-codec-32bytes!!";

	@Mock
	private MessageRepository messages;

	@Mock
	private ConversationService conversations;

	@Mock
	private UserService users;

	private MessageCursorCodec cursors;
	private MessageHistoryService service;
	private MessageHistoryController controller;
	private Authentication authUser1;

	@BeforeEach
	void setUp() {
		AppSecurityProperties props = securityPropertiesWithSecret(TEST_JWT_SECRET);
		cursors = new MessageCursorCodec(props);
		service = new MessageHistoryService(messages, conversations, users, cursors);
		controller = new MessageHistoryController(service);
		authUser1 = new UsernamePasswordAuthenticationToken("1", null, List.of());
	}

	private static AppSecurityProperties securityPropertiesWithSecret(String secret) {
		try {
			var ctor = AppSecurityProperties.class.getDeclaredConstructors()[0];
			ctor.setAccessible(true);
			Object[] args = new Object[ctor.getParameterCount()];
			Class<?>[] types = ctor.getParameterTypes();
			for (int i = 0; i < types.length; i++) {
				if (types[i] == String.class) {
					args[i] = secret;
				}
				else if (types[i] == int.class || types[i] == Integer.class) {
					args[i] = 3600;
				}
				else if (types[i] == long.class || types[i] == Long.class) {
					args[i] = 3600L;
				}
				else if (types[i] == boolean.class || types[i] == Boolean.class) {
					args[i] = false;
				}
			}
			return (AppSecurityProperties) ctor.newInstance(args);
		}
		catch (ReflectiveOperationException ex) {
			throw new IllegalStateException("Cannot instantiate AppSecurityProperties for test", ex);
		}
	}

	@Test
	void sync_blankCursor_returns400() {
		when(users.isActive(1L)).thenReturn(true);
		when(conversations.isMember(10L, 1L)).thenReturn(true);

		ApiException ex = assertThrows(ApiException.class,
				() -> controller.sync(authUser1, "10", "50", "   "));
		assertEquals(HttpStatus.BAD_REQUEST, ex.getStatus());
		assertEquals(ErrorCode.INVALID_REQUEST, ex.getCode());
	}

	@Test
	void sync_nonMember_returns403BeforeCursorCheck() {
		when(users.isActive(1L)).thenReturn(true);
		when(conversations.isMember(10L, 1L)).thenReturn(false);

		ApiException ex = assertThrows(ApiException.class,
				() -> controller.sync(authUser1, "10", "50", "anything"));
		assertEquals(HttpStatus.FORBIDDEN, ex.getStatus());
		assertEquals(ErrorCode.ACCESS_DENIED, ex.getCode());
	}

	@Test
	void sync_wrongDirectionCursor_returns409() {
		when(users.isActive(1L)).thenReturn(true);
		when(conversations.isMember(10L, 1L)).thenReturn(true);

		String historyCursor = cursors.encode(new MessageCursor(Direction.HISTORY, 1L, 10L, 5L, 5L));
		ApiException ex = assertThrows(ApiException.class,
				() -> controller.sync(authUser1, "10", "50", historyCursor));
		assertEquals(HttpStatus.CONFLICT, ex.getStatus());
		assertEquals(ErrorCode.CURSOR_RESET_REQUIRED, ex.getCode());
	}

	@Test
	void sync_emptyNewMessages_returnsResumeCursor() {
		when(users.isActive(1L)).thenReturn(true);
		when(conversations.isMember(10L, 1L)).thenReturn(true);
		when(messages.findLatestSeq(10L)).thenReturn(Optional.of(5L));
		when(messages.findByConversationIdAndSeqGreaterThanOrderBySeqAsc(eq(10L), eq(5L), any(Limit.class)))
				.thenReturn(List.of());

		String syncCursor = cursors.encode(new MessageCursor(Direction.SYNC, 1L, 10L, 5L, 5L));
		ConversationMessagePage page = controller.sync(authUser1, "10", "50", syncCursor).getBody();

		assertNotNull(page);
		assertEquals(0, page.items().size());
		assertNull(page.nextCursor());
		assertNotNull(page.resumeCursor());
	}
}