package vn.edu.uth.chat.auth;

import tools.jackson.databind.annotation.JsonDeserialize;

/** Body của login. {@link LoginRequestDeserializer} đã kiểm đủ trường, đúng kiểu, không có trường lạ. */
@JsonDeserialize(using = LoginRequestDeserializer.class)
public record LoginRequest(String identifier, String password, boolean rememberMe) {

	@Override
	public String toString() {
		// Spring có thể ghi object này ra log ở mức DEBUG: không in mật khẩu.
		return "LoginRequest[password=***, rememberMe=" + rememberMe + "]";
	}
}
