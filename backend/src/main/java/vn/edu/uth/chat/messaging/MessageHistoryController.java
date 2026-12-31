package vn.edu.uth.chat.messaging;

import java.util.regex.Pattern;

import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.media.Schema;

import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import vn.edu.uth.chat.common.error.ApiErrors;
import vn.edu.uth.chat.common.error.ApiException;
import vn.edu.uth.chat.common.error.ErrorCode;

/** API lịch sử tin nhắn. Spring Security đã kiểm access token trước khi request vào tới đây. */
@RestController
class MessageHistoryController {

	static final int DEFAULT_LIMIT = 50;

	static final int MAX_LIMIT = 100;

	private static final Pattern CONVERSATION_ID = Pattern.compile("[1-9][0-9]{0,63}");

	private static final Pattern LIMIT = Pattern.compile("[1-9][0-9]{0,2}");

	private final MessageHistoryService history;

	MessageHistoryController(MessageHistoryService history) {
		this.history = history;
	}

	/**
	 * {@code limit} nhận dạng chuỗi rồi tự kiểm: để Spring đổi sang số thì {@code limit=} (rỗng) hay
	 * {@code limit=0x10} vẫn được chấp nhận.
	 */
	@GetMapping("/api/v1/conversations/{conversationId}/messages")
	ResponseEntity<ConversationMessagePage> list(Authentication authentication, @PathVariable String conversationId,
			@Parameter(schema = @Schema(type = "integer", minimum = "1", maximum = "100", defaultValue = "50"))
			@RequestParam(required = false) String limit,
			@RequestParam(required = false) String beforeCursor) {
		return ResponseEntity.ok()
			.cacheControl(CacheControl.noStore())
			.body(history.readPage(Long.valueOf(authentication.getName()), parseConversationId(conversationId),
					parseLimit(limit), beforeCursor));
	}

	/** Đồng bộ tin nhắn tăng dần sau mốc {@code afterCursor}. */
	@GetMapping("/api/v1/conversations/{conversationId}/messages/sync")
	ResponseEntity<ConversationMessagePage> sync(Authentication authentication, @PathVariable String conversationId,
			@Parameter(schema = @Schema(type = "integer", minimum = "1", maximum = "100", defaultValue = "50"))
			@RequestParam(required = false) String limit,
			@RequestParam(required = false) String afterCursor) {
		return ResponseEntity.ok()
			.cacheControl(CacheControl.noStore())
			.body(history.syncPage(Long.valueOf(authentication.getName()), parseConversationId(conversationId),
					parseLimit(limit), afterCursor));
	}

	private static Long parseConversationId(String raw) {
		if (!CONVERSATION_ID.matcher(raw).matches()) {
			throw invalidRequest();
		}
		try {
			return Long.valueOf(raw);
		}
		catch (NumberFormatException ex) {
			// Đúng định dạng contract nhưng lớn hơn BIGINT: chắc chắn không có phòng này, trả 403 như phòng lạ.
			throw new ApiException(HttpStatus.FORBIDDEN, ErrorCode.ACCESS_DENIED, ApiErrors.messageFor(403));
		}
	}

	private static int parseLimit(String raw) {
		if (raw == null) {
			return DEFAULT_LIMIT;
		}
		if (!LIMIT.matcher(raw).matches() || Integer.parseInt(raw) > MAX_LIMIT) {
			throw invalidRequest();
		}
		return Integer.parseInt(raw);
	}

	private static ApiException invalidRequest() {
		return new ApiException(HttpStatus.BAD_REQUEST, ErrorCode.INVALID_REQUEST, ApiErrors.messageFor(400));
	}
}