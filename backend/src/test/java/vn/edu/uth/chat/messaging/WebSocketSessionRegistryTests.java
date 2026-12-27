package vn.edu.uth.chat.messaging;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Instant;
import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;

class WebSocketSessionRegistryTests {

	private final WebSocketSessionRegistry registry = new WebSocketSessionRegistry();

	@AfterEach
	void cleanup() {
		registry.shutdown();
	}

	@Test
	void revokeAuthSessionDisconnectsAllMatchingSocketsAndKeepsOtherSessionsActive() throws Exception {
		WebSocketSession wsTab1 = openSession("ws-tab-1");
		WebSocketSession wsTab2 = openSession("ws-tab-2");
		WebSocketSession wsOtherDevice = openSession("ws-other");

		Instant exp = Instant.now().plusSeconds(300);
		registry.register(wsTab1);
		registry.register(wsTab2);
		registry.register(wsOtherDevice);
		registry.markConnected("ws-tab-1", 10L, "sid-web", exp);
		registry.markConnected("ws-tab-2", 10L, "sid-web", exp);
		registry.markConnected("ws-other", 10L, "sid-mobile", exp);

		assertThat(registry.activeSessionIds(10L)).containsExactlyInAnyOrder("ws-tab-1", "ws-tab-2", "ws-other");

		registry.revokeAuthSession("sid-web");

		assertThat(registry.activeSessionIds(10L)).containsExactly("ws-other");
		assertThat(registry.isUserActive(10L)).isTrue();

		ArgumentCaptor<TextMessage> tab1Frame = ArgumentCaptor.forClass(TextMessage.class);
		verify(wsTab1).sendMessage(tab1Frame.capture());
		assertThat(tab1Frame.getValue().getPayload()).contains("x-uth-error-code:SESSION_REVOKED");

		ArgumentCaptor<TextMessage> tab2Frame = ArgumentCaptor.forClass(TextMessage.class);
		verify(wsTab2).sendMessage(tab2Frame.capture());
		assertThat(tab2Frame.getValue().getPayload()).contains("x-uth-error-code:SESSION_REVOKED");

		verify(wsOtherDevice, never()).sendMessage(any());

		TimeUnit.MILLISECONDS.sleep(450);

		ArgumentCaptor<CloseStatus> status1 = ArgumentCaptor.forClass(CloseStatus.class);
		verify(wsTab1).close(status1.capture());
		assertThat(status1.getValue().getCode()).isEqualTo(CloseStatus.POLICY_VIOLATION.getCode());
		assertThat(status1.getValue().getReason()).isEqualTo("SESSION_REVOKED");

		verify(wsTab2).close(any(CloseStatus.class));
		verify(wsOtherDevice, never()).close(any(CloseStatus.class));
	}

	@Test
	void markConnectedIgnoresUnregisteredOrClosedSession() {
		Instant exp = Instant.now().plusSeconds(300);

		registry.markConnected("ws-unregistered", 10L, "sid-web", exp);
		assertThat(registry.activeSessionIds(10L)).isEmpty();
		assertThat(registry.isUserActive(10L)).isFalse();

		WebSocketSession closed = mock(WebSocketSession.class);
		when(closed.getId()).thenReturn("ws-closed");
		when(closed.isOpen()).thenReturn(false);
		registry.register(closed);
		registry.markConnected("ws-closed", 10L, "sid-web", exp);
		assertThat(registry.activeSessionIds(10L)).isEmpty();
	}

	private static WebSocketSession openSession(String id) {
		WebSocketSession session = mock(WebSocketSession.class);
		when(session.getId()).thenReturn(id);
		when(session.isOpen()).thenReturn(true);
		return session;
	}
}
