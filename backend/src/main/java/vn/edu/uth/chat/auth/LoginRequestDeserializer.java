package vn.edu.uth.chat.auth;

import java.util.Set;
import java.util.regex.Pattern;

import tools.jackson.core.JsonParser;
import tools.jackson.databind.DeserializationContext;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ValueDeserializer;

/**
 * Đọc JSON login đúng schema {@code LoginRequest} trong contract. Sai chỗ nào cũng thành 400 INVALID_REQUEST.
 * <p>
 * Cần lớp riêng vì mặc định Jackson bỏ qua trường lạ và tự đổi kiểu (chuỗi "true" thành true, số thành chuỗi).
 * Không đưa giá trị client gửi vào thông báo lỗi, để mật khẩu không lọt ra log.
 */
class LoginRequestDeserializer extends ValueDeserializer<LoginRequest> {

	private static final Set<String> FIELDS = Set.of("identifier", "password", "rememberMe");

	/** Có ít nhất một ký tự không phải khoảng trắng và không chứa @ (không đăng nhập bằng email). */
	private static final Pattern IDENTIFIER = Pattern.compile("^(?=.*\\S)[^@]+$");

	private static final int MAX_IDENTIFIER = 254;

	private static final int MAX_PASSWORD = 256;

	@Override
	public LoginRequest deserialize(JsonParser parser, DeserializationContext context) {
		JsonNode body = context.readTree(parser);
		if (!body.isObject() || !FIELDS.equals(Set.copyOf(body.propertyNames()))) {
			return context.reportInputMismatch(LoginRequest.class, "Login body must have exactly the contract fields");
		}
		String identifier = text(body.get("identifier"), MAX_IDENTIFIER, context);
		String password = text(body.get("password"), MAX_PASSWORD, context);
		JsonNode rememberMe = body.get("rememberMe");
		if (!IDENTIFIER.matcher(identifier).matches() || !rememberMe.isBoolean()) {
			return context.reportInputMismatch(LoginRequest.class, "Invalid login field");
		}
		return new LoginRequest(identifier, password, rememberMe.booleanValue());
	}

	private static String text(JsonNode node, int maxLength, DeserializationContext context) {
		if (!node.isString() || node.stringValue().isEmpty() || node.stringValue().length() > maxLength) {
			return context.reportInputMismatch(LoginRequest.class, "Invalid login field");
		}
		return node.stringValue();
	}
}
