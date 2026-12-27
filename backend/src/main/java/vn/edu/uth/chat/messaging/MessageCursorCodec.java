package vn.edu.uth.chat.messaging;

import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.util.Base64;
import java.util.Optional;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

import org.springframework.stereotype.Component;

import vn.edu.uth.chat.common.config.AppSecurityProperties;
import vn.edu.uth.chat.messaging.MessageCursor.Direction;

/**
 * Đổi {@link MessageCursor} thành chuỗi {@code <nội dung>.<chữ ký>} và ngược lại.
 * Chữ ký HMAC-SHA256 làm cho cursor bị sửa dù một ký tự cũng không đọc được.
 * Cursor không thay cho kiểm quyền: nơi gọi vẫn phải kiểm thành viên mỗi lần đọc.
 */
@Component
class MessageCursorCodec {

	/** Độ dài tối đa của cursor theo contract. */
	static final int MAX_LENGTH = 2048;

	private static final String VERSION = "1";

	private static final String HMAC = "HmacSHA256";

	/** Tách khóa ký cursor khỏi khóa ký JWT, dù cùng sinh từ {@code JWT_SECRET}. */
	private static final String KEY_LABEL = "uth-chat/message-cursor/v1";

	private static final Base64.Encoder ENCODER = Base64.getUrlEncoder().withoutPadding();

	private final SecretKeySpec key;

	MessageCursorCodec(AppSecurityProperties props) {
		SecretKeySpec master = new SecretKeySpec(props.jwtSecret().getBytes(StandardCharsets.UTF_8), HMAC);
		this.key = new SecretKeySpec(hmac(master, KEY_LABEL), HMAC);
	}

	String encode(MessageCursor cursor) {
		String content = String.join(":", VERSION, cursor.direction().name(), Long.toString(cursor.userId()),
				Long.toString(cursor.conversationId()), Long.toString(cursor.position()),
				Long.toString(cursor.snapshotSeq()));
		String body = ENCODER.encodeToString(content.getBytes(StandardCharsets.UTF_8));
		return body + "." + sign(body);
	}

	/** Trả rỗng nếu cursor hỏng, bị sửa, sai hướng, hoặc cấp cho người hay hội thoại khác. */
	Optional<MessageCursor> decode(String token, Direction direction, long userId, long conversationId) {
		if (token == null || token.length() > MAX_LENGTH) {
			return Optional.empty();
		}
		int dot = token.indexOf('.');
		if (dot < 1) {
			return Optional.empty();
		}
		String body = token.substring(0, dot);
		// So chuỗi chữ ký thay vì so byte đã giải mã: Base64 có nhiều cách viết cho cùng một dãy byte.
		if (!MessageDigest.isEqual(sign(body).getBytes(StandardCharsets.UTF_8),
				token.substring(dot + 1).getBytes(StandardCharsets.UTF_8))) {
			return Optional.empty();
		}
		// Chữ ký đúng nghĩa là chuỗi do chính server tạo, nên phần dưới luôn đúng định dạng.
		String[] parts = new String(Base64.getUrlDecoder().decode(body), StandardCharsets.UTF_8).split(":");
		if (!VERSION.equals(parts[0])) {
			return Optional.empty();
		}
		MessageCursor cursor = new MessageCursor(Direction.valueOf(parts[1]), Long.parseLong(parts[2]),
				Long.parseLong(parts[3]), Long.parseLong(parts[4]), Long.parseLong(parts[5]));
		boolean matches = cursor.direction() == direction && cursor.userId() == userId
				&& cursor.conversationId() == conversationId;
		return matches ? Optional.of(cursor) : Optional.empty();
	}

	private String sign(String body) {
		return ENCODER.encodeToString(hmac(key, body));
	}

	private static byte[] hmac(SecretKeySpec key, String data) {
		try {
			Mac mac = Mac.getInstance(HMAC);
			mac.init(key);
			return mac.doFinal(data.getBytes(StandardCharsets.UTF_8));
		}
		catch (GeneralSecurityException ex) {
			throw new IllegalStateException("Không tạo được chữ ký cursor.", ex);
		}
	}
}
