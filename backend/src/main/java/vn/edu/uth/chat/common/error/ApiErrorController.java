package vn.edu.uth.chat.common.error;

import java.io.IOException;

import jakarta.servlet.RequestDispatcher;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import io.swagger.v3.oas.annotations.Hidden;

import org.springframework.boot.webmvc.error.ErrorController;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Thay trang lỗi mặc định của Spring Boot ({@code /error}) để lỗi phát sinh ngoài Spring MVC
 * (ví dụ trong filter) vẫn trả đúng định dạng {@link ApiError}.
 */
@Hidden // Endpoint nội bộ, không hiện trên Swagger.
@RestController
public class ApiErrorController implements ErrorController {

	private final ApiErrorWriter writer;

	public ApiErrorController(ApiErrorWriter writer) {
		this.writer = writer;
	}

	@RequestMapping("${server.error.path:/error}")
	void error(HttpServletRequest request, HttpServletResponse response) throws IOException {
		Object code = request.getAttribute(RequestDispatcher.ERROR_STATUS_CODE);
		int status = (code instanceof Integer value && value >= 400) ? value : 500;
		writer.write(request, response, status);
	}
}
