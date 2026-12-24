package vn.edu.uth.chat.messaging;

import java.io.IOException;
import java.time.Duration;
import java.time.Instant;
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

	private final ConcurrentHashMap<String, ScheduledFuture<?>> tokenTimers = new ConcurrentHashMap<>();

	private final ConcurrentHashMap<String, Long> authenticatedUsers = new ConcurrentHashMap<>();

	private final ConcurrentHashMap<String, Instant> tokenExpiry = new ConcurrentHashMap<>();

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

	void markConnected(String sessionId, Long userId, Instant expiresAt) {
		ScheduledFuture<?> task = connectTimers.remove(sessionId);
		if (task != null) {
			task.cancel(false);
		}
		authenticatedUsers.put(sessionId, userId);
		tokenExpiry.put(sessionId, expiresAt);
		long delayMillis = Math.max(0, Duration.between(Instant.now(), expiresAt).toMillis());
		ScheduledFuture<?> expiryTask = scheduler.schedule(() -> onTokenExpiry(sessionId),
				delayMillis, TimeUnit.MILLISECONDS);
		ScheduledFuture<?> previous = tokenTimers.put(sessionId, expiryTask);
		if (previous != null) {
			previous.cancel(false);
		}
	}

	void unregister(String sessionId) {
		cancelTimers(sessionId);
		authenticatedUsers.remove(sessionId);
		tokenExpiry.remove(sessionId);
		sessions.remove(sessionId);
	}

	void close(String sessionId, String reason) {
		if (sessionId == null) {
			return;
		}
		WebSocketSession session = sessions.remove(sessionId);
		cancelTimers(sessionId);
		authenticatedUsers.remove(sessionId);
		tokenExpiry.remove(sessionId);
		closeQuietly(session, CloseStatus.POLICY_VIOLATION.withReason(reason));
	}

	void closeAfter(String sessionId, String reason, Duration delay) {
		scheduler.schedule(() -> close(sessionId, reason), delay.toMillis(), TimeUnit.MILLISECONDS);
	}

	void sendStompError(String sessionId, String errorCode, String message) {
		if (sessionId == null) {
			return;
		}
		WebSocketSession session = sessions.get(sessionId);
		if (session == null || !session.isOpen()) {
			return;
		}
		String safeMessage = message == null ? "" : message.replace("\r", " ").replace("\n", " ");
		String frame = "ERROR\n"
				+ "x-uth-error-code:" + errorCode + "\n"
				+ "message:" + safeMessage + "\n\n"
				+ safeMessage + "\0";
		try {
			session.sendMessage(new org.springframework.web.socket.TextMessage(frame));
		}
		catch (IOException ex) {
			log.debug("Failed to send STOMP ERROR to session {}: {}", sessionId, ex.getMessage());
		}
	}

	boolean isUserActive(Long userId) {
		Instant now = Instant.now();
		for (var entry : authenticatedUsers.entrySet()) {
			if (!userId.equals(entry.getValue())) {
				continue;
			}
			String sessionId = entry.getKey();
			WebSocketSession session = sessions.get(sessionId);
			Instant expiresAt = tokenExpiry.get(sessionId);
			if (session != null && session.isOpen() && expiresAt != null && now.isBefore(expiresAt)) {
				return true;
			}
		}
		return false;
	}

	private void onTokenExpiry(String sessionId) {
		tokenTimers.remove(sessionId);
		authenticatedUsers.remove(sessionId);
		tokenExpiry.remove(sessionId);
		WebSocketSession session = sessions.remove(sessionId);
		closeQuietly(session, CloseStatus.POLICY_VIOLATION.withReason("ACCESS_TOKEN_EXPIRED"));
	}

	private void cancelTimers(String sessionId) {
		ScheduledFuture<?> connectTask = connectTimers.remove(sessionId);
		if (connectTask != null) {
			connectTask.cancel(false);
		}
		ScheduledFuture<?> tokenTask = tokenTimers.remove(sessionId);
		if (tokenTask != null) {
			tokenTask.cancel(false);
		}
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
