package vn.edu.uth.chat.messaging;

import java.io.IOException;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.TimeUnit;

import jakarta.annotation.PreDestroy;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.WebSocketSession;

import vn.edu.uth.chat.auth.SessionRevokedEvent;
import vn.edu.uth.chat.common.error.ErrorCode;

/**
 * Quản lý vòng đời phiên WebSocket: đóng kết nối nếu không hoàn tất STOMP {@code CONNECT}
 * trong vòng 10 giây, đóng phiên khi token hết hạn, tài khoản bị khóa hoặc phiên đăng nhập bị thu hồi.
 */
@Component
class WebSocketSessionRegistry {

	static final Duration CONNECT_TIMEOUT = Duration.ofSeconds(10);

	static final Duration CLOSE_GRACE_DELAY = Duration.ofMillis(250);

	private static final Logger log = LoggerFactory.getLogger(WebSocketSessionRegistry.class);

	private final ConcurrentHashMap<String, WebSocketSession> sessions = new ConcurrentHashMap<>();

	private final ConcurrentHashMap<String, ScheduledFuture<?>> connectTimers = new ConcurrentHashMap<>();

	private final ConcurrentHashMap<String, ScheduledFuture<?>> tokenTimers = new ConcurrentHashMap<>();

	private final ConcurrentHashMap<String, Long> authenticatedUsers = new ConcurrentHashMap<>();

	private final ConcurrentHashMap<String, String> authSessionByWsSession = new ConcurrentHashMap<>();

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

	void markConnected(String sessionId, Long userId, String authSessionId, Instant expiresAt) {
		ScheduledFuture<?> task = connectTimers.remove(sessionId);
		if (task != null) {
			task.cancel(false);
		}
		WebSocketSession session = sessions.get(sessionId);
		if (session == null || !session.isOpen() || expiresAt == null) {
			cancelTimers(sessionId);
			return;
		}
		authenticatedUsers.put(sessionId, userId);
		authSessionByWsSession.put(sessionId, authSessionId);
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
		authSessionByWsSession.remove(sessionId);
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
		authSessionByWsSession.remove(sessionId);
		tokenExpiry.remove(sessionId);
		closeQuietly(session, CloseStatus.POLICY_VIOLATION.withReason(reason));
	}

	void closeAfter(String sessionId, String reason, Duration delay) {
		if (sessionId == null || scheduler.isShutdown()) {
			return;
		}
		scheduler.schedule(() -> close(sessionId, reason), delay.toMillis(), TimeUnit.MILLISECONDS);
	}

	@TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
	public void onSessionRevoked(SessionRevokedEvent event) {
		if (event != null) {
			revokeAuthSession(event.sessionId());
		}
	}

	/**
	 * Ngắt mọi kết nối WebSocket thuộc phiên đăng nhập {@code authSessionId} sau khi DB đã commit thu hồi.
	 * Gỡ khỏi danh sách active ngay lập tức để không phát thêm tin trong lúc chờ đóng socket.
	 */
	void revokeAuthSession(String authSessionId) {
		if (authSessionId == null || authSessionId.isBlank()) {
			return;
		}
		List<String> matchingSessionIds = authSessionByWsSession.entrySet()
			.stream()
			.filter(entry -> authSessionId.equals(entry.getValue()))
			.map(Map.Entry::getKey)
			.toList();
		for (String sessionId : matchingSessionIds) {
			cancelTimers(sessionId);
			authenticatedUsers.remove(sessionId);
			authSessionByWsSession.remove(sessionId);
			tokenExpiry.remove(sessionId);
			sendStompError(sessionId, ErrorCode.SESSION_REVOKED.name(),
					"Phiên đăng nhập đã bị thu hồi. Vui lòng đăng nhập lại.");
			closeAfter(sessionId, ErrorCode.SESSION_REVOKED.name(), CLOSE_GRACE_DELAY);
		}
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
			synchronized (session) {
				if (session.isOpen()) {
					session.sendMessage(new org.springframework.web.socket.TextMessage(frame));
				}
			}
		}
		catch (IOException | IllegalStateException ex) {
			log.debug("Failed to send STOMP ERROR to session {}: {}", sessionId, ex.getClass().getSimpleName());
		}
	}

	List<String> activeSessionIds(Long userId) {
		if (userId == null) {
			return List.of();
		}
		Instant now = Instant.now();
		return authenticatedUsers.entrySet()
			.stream()
			.filter(entry -> userId.equals(entry.getValue()))
			.map(Map.Entry::getKey)
			.filter(sessionId -> {
				WebSocketSession session = sessions.get(sessionId);
				Instant expiresAt = tokenExpiry.get(sessionId);
				return session != null && session.isOpen() && expiresAt != null && now.isBefore(expiresAt);
			})
			.toList();
	}

	boolean isUserActive(Long userId) {
		return !activeSessionIds(userId).isEmpty();
	}

	private void onTokenExpiry(String sessionId) {
		tokenTimers.remove(sessionId);
		authenticatedUsers.remove(sessionId);
		authSessionByWsSession.remove(sessionId);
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
