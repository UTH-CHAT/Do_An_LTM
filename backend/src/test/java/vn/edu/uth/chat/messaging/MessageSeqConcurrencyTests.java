package vn.edu.uth.chat.messaging;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.stream.LongStream;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.IllegalTransactionStateException;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.testcontainers.mysql.MySQLContainer;

import vn.edu.uth.chat.IntegrationTest;
import vn.edu.uth.chat.TestAccounts;
import vn.edu.uth.chat.conversation.ConversationService;
import vn.edu.uth.chat.messaging.MessagePersistenceService.SaveResult;
import vn.edu.uth.chat.user.UserRepository;

class MessageSeqConcurrencyTests extends IntegrationTest {

	private static final long ROOM_1 = 9101L;

	private static final long ROOM_2 = 9102L;

	private static final int THREADS = 8;

	@Autowired
	MessagePersistenceService persistence;

	@Autowired
	ConversationService conversations;

	@Autowired
	PlatformTransactionManager txManager;

	@Autowired
	UserRepository users;

	@Autowired
	PasswordEncoder passwordEncoder;

	@Autowired
	JdbcTemplate jdbc;

	@Autowired
	MySQLContainer mysql;

	ExecutorService pool;

	Long userA;

	Long userB;

	@BeforeEach
	void setup() {
		pool = Executors.newFixedThreadPool(THREADS);
		userA = TestAccounts.create(users, passwordEncoder, "STUDENT", "ACTIVE").user().getId();
		userB = TestAccounts.create(users, passwordEncoder, "STUDENT", "ACTIVE").user().getId();
		for (long room : List.of(ROOM_1, ROOM_2)) {
			jdbc.update("INSERT INTO conversations (id, type) VALUES (?, 'DIRECT')", room);
			jdbc.update("INSERT INTO conversation_members (conversation_id, user_id) VALUES (?, ?), (?, ?)", room, userA,
					room, userB);
		}
	}

	@AfterEach
	void cleanup() {
		pool.shutdownNow();
		jdbc.update("DELETE FROM conversations WHERE id IN (?, ?)", ROOM_1, ROOM_2);
	}

	@Test
	void concurrentSendsGetUniqueContiguousSeqPerRoom() throws Exception {
		int perRoom = 60;
		List<Callable<SaveResult>> sends = new ArrayList<>();
		for (int i = 0; i < perRoom; i++) {
			Long sender = i % 2 == 0 ? userA : userB;
			for (long room : List.of(ROOM_1, ROOM_2)) {
				String messageId = UUID.randomUUID().toString();
				sends.add(() -> persistence.saveMessage(sender, room, messageId, "Tin cùng lúc 🚀"));
			}
		}

		assertThat(runTogether(sends)).allSatisfy(r -> assertThat(r).isInstanceOf(SaveResult.Saved.class));

		List<Long> expected = LongStream.rangeClosed(1, perRoom).boxed().toList();
		for (long room : List.of(ROOM_1, ROOM_2)) {
			assertThat(storedSeqs(room)).isEqualTo(expected);
			assertThat(lastSeq(room)).isEqualTo(perRoom);
		}
	}

	@Test
	void concurrentRetriesOfOneMessageStoreItOnceAndDoNotSpendSeq() throws Exception {
		String messageId = UUID.randomUUID().toString();
		List<Callable<SaveResult>> sends = new ArrayList<>();
		for (int i = 0; i < THREADS; i++) {
			sends.add(() -> persistence.saveMessage(userA, ROOM_1, messageId, "Gửi lại"));
		}

		List<SaveResult> results = runTogether(sends);

		assertThat(results).filteredOn(SaveResult.Saved.class::isInstance).hasSize(1);
		assertThat(results).filteredOn(SaveResult.Replayed.class::isInstance).hasSize(THREADS - 1);
		assertThat(storedSeqs(ROOM_1)).containsExactly(1L);
		assertThat(lastSeq(ROOM_1)).isEqualTo(1);
	}

	/** Tin sau phải chờ transaction trước kết thúc, nên người đọc không bao giờ thấy seq lớn trước seq nhỏ. */
	@Test
	void laterSendWaitsForEarlierTransactionAndRollbackReturnsSeq() throws Exception {
		CountDownLatch allocated = new CountDownLatch(1);
		CountDownLatch release = new CountDownLatch(1);
		Future<Long> earlier = pool.submit(() -> new TransactionTemplate(txManager).execute(status -> {
			long seq = conversations.allocateNextSeq(ROOM_1).orElseThrow();
			allocated.countDown();
			await(release);
			status.setRollbackOnly();
			return seq;
		}));
		await(allocated);
		Future<SaveResult> later = pool
			.submit(() -> persistence.saveMessage(userB, ROOM_1, UUID.randomUUID().toString(), "Tin sau"));

		awaitLockWaitOnConversations();
		assertThat(later.isDone()).isFalse();
		// Phòng khác không bị chặn.
		assertThat(persistence.saveMessage(userA, ROOM_2, UUID.randomUUID().toString(), "Phòng khác"))
			.isInstanceOf(SaveResult.Saved.class);

		release.countDown();
		assertThat(earlier.get(10, TimeUnit.SECONDS)).isEqualTo(1L);
		assertThat(later.get(10, TimeUnit.SECONDS)).isInstanceOf(SaveResult.Saved.class);
		assertThat(storedSeqs(ROOM_1)).containsExactly(1L);
	}

	@Test
	void allocationRequiresTransactionAndExistingRoom() {
		assertThatThrownBy(() -> conversations.allocateNextSeq(ROOM_1))
			.isInstanceOf(IllegalTransactionStateException.class);
		boolean empty = Boolean.TRUE.equals(new TransactionTemplate(txManager)
			.execute(status -> conversations.allocateNextSeq(999_999L).isEmpty()));
		assertThat(empty).isTrue();
	}

	private List<SaveResult> runTogether(List<Callable<SaveResult>> sends) throws Exception {
		CountDownLatch start = new CountDownLatch(1);
		List<Future<SaveResult>> futures = new ArrayList<>();
		for (Callable<SaveResult> send : sends) {
			futures.add(pool.submit(() -> {
				await(start);
				return send.call();
			}));
		}
		start.countDown();
		List<SaveResult> results = new ArrayList<>();
		for (Future<SaveResult> future : futures) {
			results.add(future.get(30, TimeUnit.SECONDS));
		}
		return results;
	}

	/** Hỏi MySQL tới khi có transaction thật sự đang chờ khóa dòng của bảng conversations. Cần quyền root. */
	private void awaitLockWaitOnConversations() throws InterruptedException {
		JdbcTemplate root = new JdbcTemplate(
				new DriverManagerDataSource(mysql.getJdbcUrl(), "root", mysql.getPassword()));
		long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(8);
		while (System.nanoTime() < deadline) {
			Integer waiting = root.queryForObject("SELECT COUNT(*) FROM performance_schema.data_locks "
					+ "WHERE object_name = 'conversations' AND lock_status = 'WAITING'", Integer.class);
			if (waiting != null && waiting > 0) {
				return;
			}
			TimeUnit.MILLISECONDS.sleep(50);
		}
		throw new AssertionError("Không thấy tin thứ hai chờ khóa dòng hội thoại.");
	}

	private static void await(CountDownLatch latch) {
		try {
			assertThat(latch.await(10, TimeUnit.SECONDS)).isTrue();
		}
		catch (InterruptedException ex) {
			Thread.currentThread().interrupt();
			throw new IllegalStateException(ex);
		}
	}

	private List<Long> storedSeqs(long room) {
		return jdbc.queryForList("SELECT seq FROM messages WHERE conversation_id = ? ORDER BY seq", Long.class, room);
	}

	private long lastSeq(long room) {
		return jdbc.queryForObject("SELECT last_seq FROM conversations WHERE id = ?", Long.class, room);
	}
}
