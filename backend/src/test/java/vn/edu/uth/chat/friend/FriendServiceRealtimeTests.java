package vn.edu.uth.chat.friend;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.lang.reflect.Field;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.transaction.support.SimpleTransactionStatus;
import org.springframework.transaction.support.TransactionCallback;
import org.springframework.transaction.support.TransactionTemplate;

import vn.edu.uth.chat.messaging.RealtimeEnvelope;
import vn.edu.uth.chat.messaging.RealtimePublisher;
import vn.edu.uth.chat.user.CurrentUserResponse;
import vn.edu.uth.chat.user.User;
import vn.edu.uth.chat.user.UserService;

class FriendServiceRealtimeTests {

	@Test
	void acceptPublishesFriendshipUpdateWithOtherUserToBothParties() throws Exception {
		FriendRequestRepository friendRequests = mock(FriendRequestRepository.class);
		FriendshipRepository friendships = mock(FriendshipRepository.class);
		UserService users = mock(UserService.class);
		RealtimePublisher publisher = mock(RealtimePublisher.class);
		TransactionTemplate tx = mock(TransactionTemplate.class);

		when(tx.execute(any())).thenAnswer(invocation -> {
			TransactionCallback<?> callback = invocation.getArgument(0);
			return callback.doInTransaction(new SimpleTransactionStatus());
		});

		User userA = userWithId(1L, "0000000001", "Sinh viên A");
		User userC = userWithId(3L, "0000000003", "Sinh viên C");
		FriendRequest request = new FriendRequest(1L, 3L, FriendRequestStatus.PENDING, Instant.now());
		setField(request, "id", 15L);

		when(users.getCurrentUser("3"))
			.thenReturn(new CurrentUserResponse("3", "0000000003", "Sinh viên C", List.of("STUDENT")));
		when(friendRequests.findByIdForUpdate(15L)).thenReturn(Optional.of(request));
		when(friendships.existsById(new FriendshipId(1L, 3L))).thenReturn(false);
		when(users.findMapByIds(List.of(1L, 3L))).thenReturn(Map.of(1L, userA, 3L, userC));

		FriendService service = new FriendService(friendRequests, friendships, users, publisher, tx);
		service.acceptFriendRequest("3", "15");

		ArgumentCaptor<RealtimeEnvelope> toA = ArgumentCaptor.forClass(RealtimeEnvelope.class);
		ArgumentCaptor<RealtimeEnvelope> toC = ArgumentCaptor.forClass(RealtimeEnvelope.class);
		verify(publisher).fanoutToUser(eq(1L), toA.capture());
		verify(publisher).fanoutToUser(eq(3L), toC.capture());

		assertThat(toA.getValue().type()).isEqualTo("FRIENDSHIP_UPDATE");
		assertThat(toA.getValue().conversationId()).isEqualTo("_control");
		assertThat(toA.getValue().messageId()).isNull();
		assertThat(toA.getValue().payload()).containsEntry("action", "REQUEST_ACCEPTED")
			.containsEntry("requestId", "15")
			.containsEntry("actorId", "3");
		@SuppressWarnings("unchecked")
		Map<String, Object> userInA = (Map<String, Object>) toA.getValue().payload().get("user");
		assertThat(userInA).containsEntry("id", "3");

		assertThat(toC.getValue().payload()).containsEntry("action", "REQUEST_ACCEPTED")
			.containsEntry("requestId", "15")
			.containsEntry("actorId", "3");
		@SuppressWarnings("unchecked")
		Map<String, Object> userInC = (Map<String, Object>) toC.getValue().payload().get("user");
		assertThat(userInC).containsEntry("id", "1");
	}

	private static User userWithId(Long id, String username, String displayName) throws Exception {
		User user = new User(username, "hash", displayName, "STUDENT", "ACTIVE");
		setField(user, "id", id);
		return user;
	}

	private static void setField(Object target, String name, Object value) throws Exception {
		Field field = target.getClass().getDeclaredField(name);
		field.setAccessible(true);
		field.set(target, value);
	}
}
