package vn.edu.uth.chat.messaging;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.doThrow;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.WebSocket;
import java.time.Instant;
import java.util.UUID;
import java.util.concurrent.CompletionStage;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;

import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import org.junit.jupiter.api.Test;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Import;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;

import vn.edu.uth.chat.TestAccounts;
import vn.edu.uth.chat.TestSessions;
import vn.edu.uth.chat.TestcontainersConfiguration;
import vn.edu.uth.chat.user.User;
import vn.edu.uth.chat.user.UserRepository;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
@Import(TestcontainersConfiguration.class)
class RealtimeDbFailureIntegrationTests {

	@LocalServerPort
	int port;

	@Autowired
	UserRepository users;

	@Autowired
	PasswordEncoder passwordEncoder;

	@Autowired
	JwtEncoder jwtEncoder;

	@Autowired
	JdbcTemplate jdbc;

	@MockitoSpyBean
	JwtDecoder jwtDecoder;

	@Test
	void connectWhenDatabaseFailsReturnsTemporaryFailureAndNeverLogsAccessToken() throws Exception {
		User user = TestAccounts.create(users, passwordEncoder, "STUDENT", "ACTIVE").user();
		Instant now = Instant.now();
		String accessToken = jwtEncoder.encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(),
				JwtClaimsSet.builder()
					.id(UUID.randomUUID().toString())
					.subject(user.getId().toString())
					.claim("sid", TestSessions.create(jdbc, user.getId()))
					.issuedAt(now)
					.expiresAt(now.plusSeconds(300))
					.build()))
			.getTokenValue();

		doThrow(new DataAccessResourceFailureException("Simulated database outage"))
			.when(jwtDecoder)
			.decode(accessToken);

		Logger rootLogger = (Logger) LoggerFactory.getLogger(org.slf4j.Logger.ROOT_LOGGER_NAME);
		ListAppender<ILoggingEvent> appender = new ListAppender<>();
		appender.start();
		rootLogger.addAppender(appender);
		try {
			CountDownLatch errorFrame = new CountDownLatch(1);
			CountDownLatch closed = new CountDownLatch(1);
			AtomicReference<String> errorCode = new AtomicReference<>();
			StringBuilder frame = new StringBuilder();

			WebSocket socket = HttpClient.newHttpClient()
				.newWebSocketBuilder()
				.buildAsync(URI.create("ws://localhost:" + port + "/ws/v1/realtime"), new WebSocket.Listener() {
					@Override
					public void onOpen(WebSocket webSocket) {
						webSocket.request(1);
						webSocket.sendText("CONNECT\naccept-version:1.2\nhost:localhost\nAuthorization:Bearer "
								+ accessToken + "\n\n\0", true);
					}

					@Override
					public CompletionStage<?> onText(WebSocket webSocket, CharSequence data, boolean last) {
						frame.append(data);
						if (last) {
							String text = frame.toString().replace("\r\n", "\n").replace('\r', '\n');
							if (text.startsWith("ERROR\n")) {
								int headersEnd = text.indexOf("\n\n");
								String headerBlock = headersEnd >= 0 ? text.substring(0, headersEnd) : text;
								for (String line : headerBlock.split("\\R")) {
									if (line.toLowerCase().startsWith(StompErrorHandler.ERROR_CODE_HEADER + ":")) {
										errorCode.set(line.substring(line.indexOf(':') + 1).trim());
										errorFrame.countDown();
									}
								}
							}
							frame.setLength(0);
						}
						webSocket.request(1);
						return null;
					}

					@Override
					public CompletionStage<?> onClose(WebSocket webSocket, int statusCode, String reason) {
						closed.countDown();
						return null;
					}
				})
				.join();

			try {
				assertThat(errorFrame.await(5, TimeUnit.SECONDS)).isTrue();
				assertThat(errorCode.get()).isEqualTo("TEMPORARY_FAILURE");
				assertThat(closed.await(5, TimeUnit.SECONDS)).isTrue();
			}
			finally {
				socket.abort();
			}

			assertThat(appender.list)
				.allSatisfy(event -> {
					assertThat(event.getFormattedMessage()).doesNotContain(accessToken);
					if (event.getThrowableProxy() != null) {
						assertThat(event.getThrowableProxy().getMessage()).doesNotContain(accessToken);
					}
				});
		}
		finally {
			rootLogger.detachAppender(appender);
			appender.stop();
		}
	}
}
