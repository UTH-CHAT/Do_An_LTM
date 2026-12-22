package vn.edu.uth.chat.common.error;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;

import org.springframework.http.MediaType;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/** Controller chỉ có trong test, dùng để kích hoạt từng loại lỗi. */
@RestController
public class ErrorProbeController {

	record ProbeRequest(@NotBlank String name) {
	}

	@PostMapping(path = "/test-probe/json", consumes = MediaType.APPLICATION_JSON_VALUE)
	String json(@Valid @RequestBody ProbeRequest body) {
		return body.name();
	}

	@GetMapping("/test-probe/forbidden")
	String forbidden() {
		throw new AccessDeniedException("probe");
	}

	@GetMapping("/test-probe/boom")
	String boom() {
		throw new IllegalStateException("secret internal detail");
	}
}
