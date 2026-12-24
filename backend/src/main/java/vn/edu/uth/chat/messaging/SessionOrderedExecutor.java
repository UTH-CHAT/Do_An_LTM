package vn.edu.uth.chat.messaging;

import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentLinkedQueue;
import java.util.concurrent.Executor;
import java.util.concurrent.atomic.AtomicBoolean;

import org.springframework.core.task.TaskExecutor;
import org.springframework.messaging.simp.SimpMessageHeaderAccessor;
import org.springframework.messaging.support.MessageHandlingRunnable;

/**
 * Bảo đảm mọi frame inbound trong cùng một session STOMP được xử lý tuần tự theo đúng thứ tự đến
 * (đặc biệt {@code SUBSCRIBE} xong trước khi {@code PING} chạy), trong khi các session khác nhau
 * vẫn xử lý song song trên thread pool.
 */
final class SessionOrderedExecutor implements TaskExecutor {

	private final Executor delegate;

	private final ConcurrentHashMap<String, SerialQueue> queues = new ConcurrentHashMap<>();

	SessionOrderedExecutor(Executor delegate) {
		this.delegate = delegate;
	}

	@Override
	public void execute(Runnable command) {
		String sessionId = extractSessionId(command);
		if (sessionId == null) {
			delegate.execute(command);
			return;
		}
		SerialQueue queue = queues.computeIfAbsent(sessionId, ignored -> new SerialQueue());
		queue.enqueue(sessionId, command);
	}

	private static String extractSessionId(Runnable command) {
		if (command instanceof MessageHandlingRunnable runnable) {
			return SimpMessageHeaderAccessor.getSessionId(runnable.getMessage().getHeaders());
		}
		return null;
	}

	private final class SerialQueue {

		private final ConcurrentLinkedQueue<Runnable> tasks = new ConcurrentLinkedQueue<>();

		private final AtomicBoolean running = new AtomicBoolean(false);

		void enqueue(String sessionId, Runnable task) {
			tasks.add(task);
			schedule(sessionId);
		}

		private void schedule(String sessionId) {
			if (running.compareAndSet(false, true)) {
				delegate.execute(() -> drain(sessionId));
			}
		}

		private void drain(String sessionId) {
			try {
				Runnable next;
				while ((next = tasks.poll()) != null) {
					next.run();
				}
			}
			finally {
				running.set(false);
				if (!tasks.isEmpty()) {
					schedule(sessionId);
				}
				else {
					queues.remove(sessionId, this);
					// Tránh race nếu task mới được thêm ngay giữa isEmpty() và remove().
					if (!tasks.isEmpty()) {
						queues.putIfAbsent(sessionId, this);
						schedule(sessionId);
					}
				}
			}
		}
	}
}
