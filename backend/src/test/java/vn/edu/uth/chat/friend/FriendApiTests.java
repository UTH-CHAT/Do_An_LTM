package vn.edu.uth.chat.friend;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.test.web.servlet.MockMvc;

import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;
import vn.edu.uth.chat.IntegrationTest;
import vn.edu.uth.chat.TestAccounts;
import vn.edu.uth.chat.TestSessions;
import vn.edu.uth.chat.user.User;
import vn.edu.uth.chat.user.UserRepository;

class FriendApiTests extends IntegrationTest {

	@Autowired
	MockMvc mvc;

	@Autowired
	JsonMapper json;

	@Autowired
	UserRepository users;

	@Autowired
	FriendRequestRepository friendRequests;

	@Autowired
	FriendshipRepository friendships;

	@Autowired
	PasswordEncoder passwordEncoder;

	@Autowired
	JwtEncoder jwtEncoder;

	@Autowired
	JdbcTemplate jdbc;

	User userA;

	User userB;

	User userC;

	User lockedUser;

	String tokenA;

	String tokenB;

	String tokenC;

	@BeforeEach
	void setUp() {
		friendRequests.deleteAll();
		friendships.deleteAll();

		userA = TestAccounts.create(users, passwordEncoder, "STUDENT", "ACTIVE").user();
		userB = TestAccounts.create(users, passwordEncoder, "STUDENT", "ACTIVE").user();
		userC = TestAccounts.create(users, passwordEncoder, "STUDENT", "ACTIVE").user();
		lockedUser = TestAccounts.create(users, passwordEncoder, "STUDENT", "LOCKED").user();

		tokenA = issueToken(userA.getId());
		tokenB = issueToken(userB.getId());
		tokenC = issueToken(userC.getId());
	}

	@Test
	void acceptFriendRequestAddsBothUsersToEachOthersFriendList() throws Exception {
		MockHttpServletResponse sendRes = sendFriendRequest(tokenA, userC.getId().toString());
		assertThat(sendRes.getStatus()).isEqualTo(201);
		assertThat(sendRes.getHeader("Cache-Control")).isEqualTo("no-store");
		assertThat(sendRes.getHeader("X-Request-Id")).isNotBlank();

		Map<String, Object> created = parse(sendRes);
		String requestId = (String) created.get("id");
		assertThat(created.get("status")).isEqualTo("PENDING");
		assertThat(created.get("createdAt").toString()).endsWith("Z");
		assertThat(created.get("updatedAt").toString()).endsWith("Z");
		assertThat(((Map<?, ?>) created.get("sender")).get("id")).isEqualTo(userA.getId().toString());
		assertThat(((Map<?, ?>) created.get("receiver")).get("id")).isEqualTo(userC.getId().toString());

		// Kiểm tra danh sách lời mời và trạng thái hai chiều trước khi đồng ý
		Map<String, Object> outgoingA = parse(getRequests(tokenA, "outgoing", "PENDING"));
		assertThat(items(outgoingA)).hasSize(1);
		assertThat(items(outgoingA).get(0).get("id")).isEqualTo(requestId);

		Map<String, Object> incomingC = parse(getRequests(tokenC, "incoming", "PENDING"));
		assertThat(items(incomingC)).hasSize(1);
		assertThat(items(incomingC).get(0).get("id")).isEqualTo(requestId);

		assertThat(parse(getStatus(tokenA, userC.getId().toString())))
			.containsEntry("userId", userC.getId().toString())
			.containsEntry("status", "PENDING_OUTGOING")
			.containsEntry("requestId", requestId);
		assertThat(parse(getStatus(tokenC, userA.getId().toString())))
			.containsEntry("userId", userA.getId().toString())
			.containsEntry("status", "PENDING_INCOMING")
			.containsEntry("requestId", requestId);

		// C đồng ý lời mời
		MockHttpServletResponse acceptRes = mvc.perform(post("/api/v1/friends/requests/" + requestId + "/accept")
			.header("Authorization", "Bearer " + tokenC)).andReturn().getResponse();
		assertThat(acceptRes.getStatus()).isEqualTo(200);
		assertThat(parse(acceptRes)).containsEntry("id", requestId).containsEntry("status", "ACCEPTED");

		// Hai bên đều có tên nhau trong danh sách bạn bè
		List<Map<String, Object>> friendsOfA = items(parse(listFriends(tokenA, null)));
		assertThat(friendsOfA).hasSize(1);
		assertThat(friendsOfA.get(0)).containsEntry("userId", userC.getId().toString())
			.containsEntry("identifier", userC.getUsername())
			.containsEntry("displayName", userC.getDisplayName());
		assertThat(friendsOfA.get(0).get("friendsSince").toString()).endsWith("Z");

		List<Map<String, Object>> friendsOfC = items(parse(listFriends(tokenC, null)));
		assertThat(friendsOfC).hasSize(1);
		assertThat(friendsOfC.get(0)).containsEntry("userId", userA.getId().toString())
			.containsEntry("identifier", userA.getUsername())
			.containsEntry("displayName", userA.getDisplayName());

		assertThat(parse(getStatus(tokenA, userC.getId().toString())))
			.containsEntry("status", "FRIENDS")
			.containsEntry("requestId", null);
		assertThat(parse(getStatus(tokenC, userA.getId().toString())))
			.containsEntry("status", "FRIENDS")
			.containsEntry("requestId", null);
	}

	@Test
	void duplicateFriendRequestDoesNotCreateSecondRow() throws Exception {
		assertThat(sendFriendRequest(tokenA, userC.getId().toString()).getStatus()).isEqualTo(201);

		// Gửi lại lần 2 cùng chiều A -> C
		MockHttpServletResponse duplicateRes = sendFriendRequest(tokenA, userC.getId().toString());
		assertError(duplicateRes, 409, "FRIEND_REQUEST_ALREADY_EXISTS");

		// Gửi ngược chiều C -> A khi đang có lời mời PENDING
		MockHttpServletResponse reverseRes = sendFriendRequest(tokenC, userA.getId().toString());
		assertError(reverseRes, 409, "FRIEND_REQUEST_ALREADY_EXISTS");

		assertThat(friendRequests.count()).isEqualTo(1);
	}

	@Test
	void concurrentDuplicateRequestsCreateExactlyOnePendingRequest() throws Exception {
		ExecutorService pool = Executors.newFixedThreadPool(2);
		CountDownLatch ready = new CountDownLatch(2);
		CountDownLatch start = new CountDownLatch(1);
		try {
			Future<Integer> f1 = pool.submit(() -> {
				ready.countDown();
				start.await(5, TimeUnit.SECONDS);
				return sendFriendRequest(tokenA, userC.getId().toString()).getStatus();
			});
			Future<Integer> f2 = pool.submit(() -> {
				ready.countDown();
				start.await(5, TimeUnit.SECONDS);
				return sendFriendRequest(tokenA, userC.getId().toString()).getStatus();
			});

			assertThat(ready.await(5, TimeUnit.SECONDS)).isTrue();
			start.countDown();

			List<Integer> statuses = List.of(f1.get(10, TimeUnit.SECONDS), f2.get(10, TimeUnit.SECONDS));
			assertThat(statuses).containsExactlyInAnyOrder(201, 409);
			assertThat(friendRequests.count()).isEqualTo(1);
		}
		finally {
			pool.shutdownNow();
		}
	}

	@Test
	void sendRequestWhenAlreadyFriendsReturnsConflict() throws Exception {
		String requestId = (String) parse(sendFriendRequest(tokenA, userC.getId().toString())).get("id");
		assertThat(mvc.perform(post("/api/v1/friends/requests/" + requestId + "/accept")
			.header("Authorization", "Bearer " + tokenC)).andReturn().getResponse().getStatus()).isEqualTo(200);

		assertError(sendFriendRequest(tokenA, userC.getId().toString()), 409, "ALREADY_FRIENDS");
		assertError(sendFriendRequest(tokenC, userA.getId().toString()), 409, "ALREADY_FRIENDS");
	}

	@Test
	void rejectRequestAllowsResendingLater() throws Exception {
		String requestId = (String) parse(sendFriendRequest(tokenA, userC.getId().toString())).get("id");

		// Người gửi hoặc người thứ 3 không được từ chối
		assertError(mvc.perform(post("/api/v1/friends/requests/" + requestId + "/reject")
			.header("Authorization", "Bearer " + tokenA)).andReturn().getResponse(), 403, "ACCESS_DENIED");
		assertError(mvc.perform(post("/api/v1/friends/requests/" + requestId + "/reject")
			.header("Authorization", "Bearer " + tokenB)).andReturn().getResponse(), 403, "ACCESS_DENIED");

		MockHttpServletResponse rejectRes = mvc.perform(post("/api/v1/friends/requests/" + requestId + "/reject")
			.header("Authorization", "Bearer " + tokenC)).andReturn().getResponse();
		assertThat(rejectRes.getStatus()).isEqualTo(200);
		assertThat(parse(rejectRes)).containsEntry("status", "REJECTED");

		// Không thể từ chối hoặc chấp nhận lại lời mời đã REJECTED
		assertError(mvc.perform(post("/api/v1/friends/requests/" + requestId + "/accept")
			.header("Authorization", "Bearer " + tokenC)).andReturn().getResponse(), 409,
				"FRIEND_REQUEST_NOT_PENDING");

		assertThat(parse(getStatus(tokenA, userC.getId().toString())))
			.containsEntry("status", "NONE")
			.containsEntry("requestId", null);

		// A có thể gửi lại lời mời mới
		MockHttpServletResponse resendRes = sendFriendRequest(tokenA, userC.getId().toString());
		assertThat(resendRes.getStatus()).isEqualTo(201);
		assertThat(parse(resendRes).get("id")).isNotEqualTo(requestId);
	}

	@Test
	void cancelRequestOnlyAllowedForSenderAndAllowsResending() throws Exception {
		String requestId = (String) parse(sendFriendRequest(tokenA, userC.getId().toString())).get("id");

		// Người nhận không được hủy
		assertError(mvc.perform(delete("/api/v1/friends/requests/" + requestId)
			.header("Authorization", "Bearer " + tokenC)).andReturn().getResponse(), 403, "ACCESS_DENIED");

		MockHttpServletResponse cancelRes = mvc.perform(delete("/api/v1/friends/requests/" + requestId)
			.header("Authorization", "Bearer " + tokenA)).andReturn().getResponse();
		assertThat(cancelRes.getStatus()).isEqualTo(204);

		// Hủy lần nữa trả 409
		assertError(mvc.perform(delete("/api/v1/friends/requests/" + requestId)
			.header("Authorization", "Bearer " + tokenA)).andReturn().getResponse(), 409,
				"FRIEND_REQUEST_NOT_PENDING");

		assertThat(parse(getStatus(tokenA, userC.getId().toString()))).containsEntry("status", "NONE");
		assertThat(sendFriendRequest(tokenA, userC.getId().toString()).getStatus()).isEqualTo(201);
	}

	@Test
	void removeFriendRemovesRelationshipFromBothSides() throws Exception {
		String requestId = (String) parse(sendFriendRequest(tokenA, userC.getId().toString())).get("id");
		assertThat(mvc.perform(post("/api/v1/friends/requests/" + requestId + "/accept")
			.header("Authorization", "Bearer " + tokenC)).andReturn().getResponse().getStatus()).isEqualTo(200);

		MockHttpServletResponse removeRes = mvc.perform(delete("/api/v1/friends/" + userC.getId())
			.header("Authorization", "Bearer " + tokenA)).andReturn().getResponse();
		assertThat(removeRes.getStatus()).isEqualTo(204);

		assertThat(items(parse(listFriends(tokenA, null)))).isEmpty();
		assertThat(items(parse(listFriends(tokenC, null)))).isEmpty();

		// Hủy kết bạn lần 2 trả 404 FRIENDSHIP_NOT_FOUND
		assertError(mvc.perform(delete("/api/v1/friends/" + userC.getId())
			.header("Authorization", "Bearer " + tokenA)).andReturn().getResponse(), 404, "FRIENDSHIP_NOT_FOUND");
	}

	@Test
	void listFriendsSupportsQueryFilter() throws Exception {
		String req1 = (String) parse(sendFriendRequest(tokenA, userB.getId().toString())).get("id");
		String req2 = (String) parse(sendFriendRequest(tokenA, userC.getId().toString())).get("id");
		mvc.perform(post("/api/v1/friends/requests/" + req1 + "/accept").header("Authorization", "Bearer " + tokenB));
		mvc.perform(post("/api/v1/friends/requests/" + req2 + "/accept").header("Authorization", "Bearer " + tokenC));

		List<Map<String, Object>> filtered = items(parse(listFriends(tokenA, userC.getUsername())));
		assertThat(filtered).hasSize(1);
		assertThat(filtered.get(0)).containsEntry("userId", userC.getId().toString());
	}

	@Test
	void validationAndAuthorizationErrorsFollowContract() throws Exception {
		// Thiếu token -> 401
		assertThat(mvc.perform(get("/api/v1/friends")).andReturn().getResponse().getStatus()).isEqualTo(401);

		// Tự kết bạn với chính mình -> 400
		assertError(sendFriendRequest(tokenA, userA.getId().toString()), 400, "INVALID_REQUEST");

		// Người nhận không tồn tại hoặc bị khóa -> 404 USER_NOT_FOUND
		assertError(sendFriendRequest(tokenA, "999999999"), 404, "USER_NOT_FOUND");
		assertError(sendFriendRequest(tokenA, lockedUser.getId().toString()), 404, "USER_NOT_FOUND");

		// Body sai schema (trường lạ hoặc sai kiểu) -> 400 INVALID_REQUEST
		MockHttpServletResponse extraField = mvc.perform(post("/api/v1/friends/requests")
			.header("Authorization", "Bearer " + tokenA)
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"targetUserId\":\"" + userC.getId() + "\",\"role\":\"ADMIN\"}")).andReturn().getResponse();
		assertError(extraField, 400, "INVALID_REQUEST");

		MockHttpServletResponse wrongType = mvc.perform(post("/api/v1/friends/requests")
			.header("Authorization", "Bearer " + tokenA)
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"targetUserId\":" + userC.getId() + "}")).andReturn().getResponse();
		assertError(wrongType, 400, "INVALID_REQUEST");

		// Sai Content-Type -> 415
		MockHttpServletResponse wrongContentType = mvc.perform(post("/api/v1/friends/requests")
			.header("Authorization", "Bearer " + tokenA)
			.contentType(MediaType.TEXT_PLAIN)
			.content("hello")).andReturn().getResponse();
		assertError(wrongContentType, 415, "UNSUPPORTED_MEDIA_TYPE");

		// Không tìm thấy lời mời -> 404 FRIEND_REQUEST_NOT_FOUND
		assertError(mvc.perform(post("/api/v1/friends/requests/999999999/accept")
			.header("Authorization", "Bearer " + tokenA)).andReturn().getResponse(), 404, "FRIEND_REQUEST_NOT_FOUND");

		// Tham số direction / status sai -> 400 INVALID_REQUEST
		assertError(getRequests(tokenA, "sideways", "PENDING"), 400, "INVALID_REQUEST");
		assertError(getRequests(tokenA, "incoming", "UNKNOWN"), 400, "INVALID_REQUEST");
	}

	private MockHttpServletResponse sendFriendRequest(String token, String targetUserId) throws Exception {
		return mvc.perform(post("/api/v1/friends/requests")
			.header("Authorization", "Bearer " + token)
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"targetUserId\":\"" + targetUserId + "\"}")).andReturn().getResponse();
	}

	private MockHttpServletResponse listFriends(String token, String q) throws Exception {
		var req = get("/api/v1/friends").header("Authorization", "Bearer " + token);
		if (q != null) {
			req.param("q", q);
		}
		return mvc.perform(req).andReturn().getResponse();
	}

	private MockHttpServletResponse getRequests(String token, String direction, String status) throws Exception {
		return mvc.perform(get("/api/v1/friends/requests")
			.header("Authorization", "Bearer " + token)
			.param("direction", direction)
			.param("status", status)).andReturn().getResponse();
	}

	private MockHttpServletResponse getStatus(String token, String targetUserId) throws Exception {
		return mvc.perform(get("/api/v1/friends/status/" + targetUserId)
			.header("Authorization", "Bearer " + token)).andReturn().getResponse();
	}

	private void assertError(MockHttpServletResponse response, int status, String code) throws Exception {
		assertThat(response.getStatus()).isEqualTo(status);
		assertThat(parse(response)).containsOnlyKeys("code", "message", "requestId").containsEntry("code", code);
	}

	@SuppressWarnings("unchecked")
	private static List<Map<String, Object>> items(Map<String, Object> body) {
		return (List<Map<String, Object>>) body.get("items");
	}

	private Map<String, Object> parse(MockHttpServletResponse response) throws Exception {
		return json.readValue(response.getContentAsString(StandardCharsets.UTF_8), new TypeReference<>() {
		});
	}

	private String issueToken(Long userId) {
		String sid = TestSessions.create(jdbc, userId);
		Instant now = Instant.now();
		JwtClaimsSet claims = JwtClaimsSet.builder()
			.subject(userId.toString())
			.claim("sid", sid)
			.issuedAt(now)
			.expiresAt(now.plusSeconds(900))
			.build();
		return jwtEncoder.encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), claims))
			.getTokenValue();
	}
}
