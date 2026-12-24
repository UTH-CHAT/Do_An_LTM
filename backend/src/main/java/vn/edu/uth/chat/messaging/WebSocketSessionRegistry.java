package vn.edu.uth.chat.messaging;

import java.io.IOException;
import java.time.Duration;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.TimeUnit;

import jakarta.annotation.PreDestroy;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.WebSocketSession;

/**
 * Quản lý vòng đời phiên WebSocket: đóng kết nối nếu không hoàn tất STOMP {@code CONNECT}
 * trong vòng 10 giây, và đóng phiên khi token hết hạn hoặc tài khoản bị khóa.
 */
@Component
class WebSocketSessionRegistry {

	static final Duration CONNECT_TIMEOUT = Duration.ofSeconds(10);

	private static final Logger log = LoggerFactory.getLogger(WebSocketSessionRegistry.class);

	private final ConcurrentHashMap<String, WebSocketSession> sessions = new ConcurrentHashMap<>();

	private final ConcurrentHashMap<String, ScheduledFuture<?>> connectTimers = new ConcurrentHashMap<>();

	private final ScheduledExecutorService scheduler = Executors.newSingleThreadScheduledExecutor(r -> {
		Thread t = new Thread(r, "stomp-connect-timeout");
		t.setDaemon(true);
		return t;
	});

	void register(WebSocketSession session) {
		String sessionId = session.getId();
		sessions.put(sessionId, session);
		ScheduledFuture<?> task = scheduler.schedule(() -> onConnectTimeout(sessionId), CONNECT_TIMEOUT.toMillis(),
				TimeUnit.MILLISECONDS);
		ScheduledFuture<?> previous = connectTimers.put(sessionId, task);
		if (previous != null) {
			previous.cancel(false);
		}
	}

	void markConnected(String sessionId) {
		ScheduledFuture<?> task = connectTimers.remove(sessionId);
		if (task != null) {
			task.cancel(false);
		}
	}

	void unregister(String sessionId) {
		markConnected(sessionId);
		sessions.remove(sessionId);
	}

	void close(String sessionId, String reason) {
		if (sessionId == null) {
			return;
		}
		WebSocketSession session = sessions.remove(sessionId);
		markConnected(sessionId);
		closeQuietly(session, CloseStatus.POLICY_VIOLATION.withReason(reason));
	}

	private void onConnectTimeout(String sessionId) {
		connectTimers.remove(sessionId);
		WebSocketSession session = sessions.remove(sessionId);
		if (session != null && session.isOpen()) {
			log.debug("Closing WebSocket session {} due to CONNECT timeout", sessionId);
			closeQuietly(session, CloseStatus.POLICY_VIOLATION.withReason("CONNECT timeout"));
		}
	}

	private static void closeQuietly(WebSocketSession session, CloseStatus status) {
		if (session == null || !session.isOpen()) {
			return;
		}
		try {
			session.close(status);
		}
		catch (IOException ex) {
			log.debug("Failed to close WebSocket session {}: {}", session.getId(), ex.getMessage());
		}
	}

	@PreDestroy
	void shutdown() {
		scheduler.shutdownNow();
	}
}
