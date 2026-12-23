package vn.edu.uth.chat.common.web;

import java.io.IOException;
import java.util.UUID;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import org.slf4j.MDC;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Gắn một requestId (UUID do server cấp) cho mỗi request: lưu vào request attribute, MDC (log)
 * và header phản hồi {@code X-Request-Id}. Không nhận requestId từ client, theo contract.
 * Chạy trước Spring Security để cả lỗi 401/403 cũng có requestId.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
public class RequestIdFilter extends OncePerRequestFilter {

	public static final String HEADER = "X-Request-Id";
	public static final String ATTRIBUTE = RequestIdFilter.class.getName() + ".requestId";
	public static final String MDC_KEY = "requestId";

	@Override
	protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
			throws ServletException, IOException {
		String requestId = UUID.randomUUID().toString();
		request.setAttribute(ATTRIBUTE, requestId);
		response.setHeader(HEADER, requestId);
		MDC.put(MDC_KEY, requestId);
		try {
			chain.doFilter(request, response);
		}
		finally {
			MDC.remove(MDC_KEY);
		}
	}

	@Override
	protected boolean shouldNotFilterErrorDispatch() {
		// Error dispatch dùng lại requestId của request gốc (attribute vẫn còn).
		return true;
	}

	/** Lấy requestId của request hiện tại; tạo mới nếu vì lý do nào đó chưa có. */
	public static String currentRequestId(HttpServletRequest request) {
		Object value = request.getAttribute(ATTRIBUTE);
		if (value instanceof String id) {
			return id;
		}
		String id = UUID.randomUUID().toString();
		request.setAttribute(ATTRIBUTE, id);
		return id;
	}
}
