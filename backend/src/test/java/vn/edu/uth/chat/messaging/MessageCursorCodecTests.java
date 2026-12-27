package vn.edu.uth.chat.messaging;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.List;

import org.junit.jupiter.api.Test;

import vn.edu.uth.chat.common.config.AppSecurityProperties;
import vn.edu.uth.chat.messaging.MessageCursor.Direction;

class MessageCursorCodecTests {

	private final MessageCursorCodec codec = codec("test-only-secret-aaaaaaaaaaaaaaaaaaaaaaaa");

	private final MessageCursor cursor = new MessageCursor(Direction.HISTORY, 7L, 101L, 51L, 120L);

	@Test
	void roundTripsBothDirections() {
		assertThat(codec.decode(codec.encode(cursor), Direction.HISTORY, 7L, 101L)).contains(cursor);

		MessageCursor sync = new MessageCursor(Direction.SYNC, 7L, 101L, 0L, 0L);
		assertThat(codec.decode(codec.encode(sync), Direction.SYNC, 7L, 101L)).contains(sync);
	}

	@Test
	void rejectsOtherUserRoomDirectionAndKey() {
		String token = codec.encode(cursor);
		assertThat(codec.decode(token, Direction.HISTORY, 8L, 101L)).isEmpty();
		assertThat(codec.decode(token, Direction.HISTORY, 7L, 103L)).isEmpty();
		assertThat(codec.decode(token, Direction.SYNC, 7L, 101L)).isEmpty();
		assertThat(codec("test-only-secret-bbbbbbbbbbbbbbbbbbbbbbbb").decode(token, Direction.HISTORY, 7L, 101L))
			.isEmpty();
	}

	@Test
	void rejectsChangeOfAnySingleCharacter() {
		String token = codec.encode(cursor);
		for (int i = 0; i < token.length(); i++) {
			char replacement = token.charAt(i) == 'A' ? 'B' : 'A';
			String tampered = token.substring(0, i) + replacement + token.substring(i + 1);
			assertThat(codec.decode(tampered, Direction.HISTORY, 7L, 101L)).as("position %d", i).isEmpty();
		}
	}

	@Test
	void rejectsRewrittenContentWithOldSignatureAndGarbage() {
		String token = codec.encode(cursor);
		String forgedBody = Base64.getUrlEncoder()
			.withoutPadding()
			.encodeToString("1:HISTORY:7:103:51:120".getBytes(StandardCharsets.UTF_8));
		String forged = forgedBody + token.substring(token.indexOf('.'));
		assertThat(codec.decode(forged, Direction.HISTORY, 7L, 103L)).isEmpty();

		for (String garbage : List.of("", ".", "abc", "abc.", ".abc", "a.b.c", "tiếng Việt 😀", token + "=",
				token + ".", "a".repeat(MessageCursorCodec.MAX_LENGTH + 1))) {
			assertThat(codec.decode(garbage, Direction.HISTORY, 7L, 101L)).as(garbage).isEmpty();
		}
		assertThat(codec.decode(null, Direction.HISTORY, 7L, 101L)).isEmpty();
	}

	private static MessageCursorCodec codec(String secret) {
		return new MessageCursorCodec(new AppSecurityProperties(secret, List.of(), false));
	}
}
