package vn.edu.uth.chat.messaging;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.Test;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageHandler;
import org.springframework.messaging.simp.SimpMessageHeaderAccessor;
import org.springframework.messaging.support.MessageBuilder;
import org.springframework.messaging.support.MessageHandlingRunnable;

class SessionOrderedExecutorTests {

	@Test
	void executesTasksInStrictFifoOrderPerSession() throws InterruptedException {
		ExecutorService pool = Executors.newFixedThreadPool(4);
		try {
			SessionOrderedExecutor ordered = new SessionOrderedExecutor(pool);
			List<Integer> observed = Collections.synchronizedList(new ArrayList<>());
			CountDownLatch done = new CountDownLatch(20);

			for (int i = 0; i < 20; i++) {
				int index = i;
				ordered.execute(taskForSession("session-A", () -> {
					if (index == 0) {
						try {
							Thread.sleep(25);
						}
						catch (InterruptedException e) {
							Thread.currentThread().interrupt();
						}
					}
					observed.add(index);
					done.countDown();
				}));
			}

			assertThat(done.await(5, TimeUnit.SECONDS)).isTrue();
			assertThat(observed).containsExactly(0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19);
		}
		finally {
			pool.shutdownNow();
		}
	}

	private static MessageHandlingRunnable taskForSession(String sessionId, Runnable body) {
		Message<byte[]> msg = MessageBuilder.withPayload(new byte[0])
			.setHeader(SimpMessageHeaderAccessor.SESSION_ID_HEADER, sessionId)
			.build();
		return new MessageHandlingRunnable() {
			@Override
			public Message<?> getMessage() {
				return msg;
			}

			@Override
			public MessageHandler getMessageHandler() {
				return ignored -> {
				};
			}

			@Override
			public void run() {
				body.run();
			}
		};
	}
}
