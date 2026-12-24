package vn.edu.uth.chat.messaging;

import java.util.List;
import java.util.Map;
import java.util.Set;

import jakarta.servlet.ServletContext;
import jakarta.websocket.server.ServerContainer;

import org.springframework.boot.autoconfigure.condition.ConditionalOnWebApplication;
import org.springframework.boot.autoconfigure.condition.ConditionalOnWebApplication.Type;
import org.springframework.beans.factory.config.BeanPostProcessor;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpStatus;
import org.springframework.http.server.ServerHttpRequest;
import org.springframework.http.server.ServerHttpResponse;
import org.springframework.messaging.simp.config.ChannelRegistration;
import org.springframework.messaging.simp.config.MessageBrokerRegistry;
import org.springframework.scheduling.concurrent.ThreadPoolTaskExecutor;
import org.springframework.scheduling.concurrent.ThreadPoolTaskScheduler;
import org.springframework.util.MultiValueMap;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.WebSocketHandler;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.config.annotation.EnableWebSocketMessageBroker;
import org.springframework.web.socket.config.annotation.StompEndpointRegistry;
import org.springframework.web.socket.config.annotation.WebSocketMessageBrokerConfigurer;
import org.springframework.web.socket.config.annotation.WebSocketTransportRegistration;
import org.springframework.web.socket.handler.WebSocketHandlerDecorator;
import org.springframework.web.socket.messaging.StompSubProtocolHandler;
import org.springframework.web.socket.server.standard.ServletServerContainerFactoryBean;
import org.springframework.web.socket.server.HandshakeInterceptor;
import org.springframework.web.util.UriComponentsBuilder;

import vn.edu.uth.chat.common.config.AppSecurityProperties;

/**
 * Cấu hình WebSocket STOMP 1.2 thuần tại {@code /ws/v1/realtime} (không SockJS) theo
 * {@code docs/contracts/realtime-protocol.md}.
 */
@Configuration
@EnableWebSocketMessageBroker
class WebSocketConfig implements WebSocketMessageBrokerConfigurer {

	static final String ENDPOINT = "/ws/v1/realtime";

	private static final int MAX_FRAME_BYTES = 64 * 1024;

	private static final int SEND_BUFFER_BYTES = 512 * 1024;

	private static final int SEND_TIME_LIMIT_MS = 20_000;

	private static final long HEARTBEAT_MS = 10_000L;

	private static final Set<String> FORBIDDEN_QUERY_PARAMS = Set.of("token", "access_token", "accesstoken", "jwt",
			"authorization");

	private final AppSecurityProperties securityProperties;

	private final StompAuthChannelInterceptor authInterceptor;

	private final StompErrorHandler errorHandler;

	private final WebSocketSessionRegistry sessionRegistry;

	WebSocketConfig(AppSecurityProperties securityProperties, StompAuthChannelInterceptor authInterceptor,
			StompErrorHandler errorHandler, WebSocketSessionRegistry sessionRegistry) {
		this.securityProperties = securityProperties;
		this.authInterceptor = authInterceptor;
		this.errorHandler = errorHandler;
		this.sessionRegistry = sessionRegistry;
	}

	@Override
	public void registerStompEndpoints(StompEndpointRegistry registry) {
		List<String> origins = securityProperties.corsAllowedOrigins();
		var endpoint = registry.addEndpoint(ENDPOINT).addInterceptors(rejectTokenInQueryInterceptor());
		if (!origins.isEmpty()) {
			endpoint.setAllowedOrigins(origins.toArray(String[]::new));
		}
		registry.setErrorHandler(errorHandler);
	}

	@Override
	public void configureMessageBroker(MessageBrokerRegistry registry) {
		registry.enableSimpleBroker("/queue")
			.setHeartbeatValue(new long[] { HEARTBEAT_MS, HEARTBEAT_MS })
			.setTaskScheduler(stompHeartbeatScheduler());
		registry.setApplicationDestinationPrefixes("/app");
		registry.setUserDestinationPrefix("/user");
		registry.setPreservePublishOrder(true);
	}

	@Override
	public void configureClientInboundChannel(ChannelRegistration registration) {
		registration.interceptors(authInterceptor);
	}

	@Bean
	@ConditionalOnWebApplication(type = Type.SERVLET)
	static ServletServerContainerFactoryBean servletServerContainerFactoryBean() {
		ConditionalServletServerContainerFactoryBean container = new ConditionalServletServerContainerFactoryBean();
		container.setMaxTextMessageBufferSize(MAX_FRAME_BYTES);
		container.setMaxBinaryMessageBufferSize(MAX_FRAME_BYTES);
		container.setMaxSessionIdleTimeout(60_000L);
		return container;
	}

	static final class ConditionalServletServerContainerFactoryBean extends ServletServerContainerFactoryBean {

		private ServletContext servletContext;

		@Override
		public void setServletContext(ServletContext servletContext) {
			this.servletContext = servletContext;
			super.setServletContext(servletContext);
		}

		@Override
		public void afterPropertiesSet() {
			if (servletContext != null
					&& servletContext.getAttribute("jakarta.websocket.server.ServerContainer") != null) {
				super.afterPropertiesSet();
			}
		}

		@Override
		public ServerContainer getObject() {
			if (servletContext == null
					|| servletContext.getAttribute("jakarta.websocket.server.ServerContainer") == null) {
				return null;
			}
			return super.getObject();
		}
	}

	@Bean
	static BeanPostProcessor stompReceiveOrderBeanPostProcessor() {
		return new BeanPostProcessor() {
			@Override
			public Object postProcessAfterInitialization(Object bean, String beanName) {
				if (bean instanceof StompSubProtocolHandler handler) {
					handler.setPreserveReceiveOrder(true);
				}
				return bean;
			}
		};
	}

	@Override
	public void configureWebSocketTransport(WebSocketTransportRegistration registration) {
		registration.setMessageSizeLimit(MAX_FRAME_BYTES);
		registration.setSendBufferSizeLimit(SEND_BUFFER_BYTES);
		registration.setSendTimeLimit(SEND_TIME_LIMIT_MS);
		registration.addDecoratorFactory(handler -> new WebSocketHandlerDecorator(handler) {
			@Override
			public void afterConnectionEstablished(WebSocketSession session) throws Exception {
				sessionRegistry.register(session);
				super.afterConnectionEstablished(session);
			}

			@Override
			public void afterConnectionClosed(WebSocketSession session, CloseStatus closeStatus) throws Exception {
				sessionRegistry.unregister(session.getId());
				super.afterConnectionClosed(session, closeStatus);
			}
		});
	}

	@Bean
	ThreadPoolTaskScheduler stompHeartbeatScheduler() {
		ThreadPoolTaskScheduler scheduler = new ThreadPoolTaskScheduler();
		scheduler.setPoolSize(1);
		scheduler.setThreadNamePrefix("stomp-heartbeat-");
		scheduler.initialize();
		return scheduler;
	}

	@Bean
	ThreadPoolTaskExecutor stompInboundTaskExecutor() {
		ThreadPoolTaskExecutor executor = new ThreadPoolTaskExecutor();
		executor.setCorePoolSize(4);
		executor.setMaxPoolSize(16);
		executor.setQueueCapacity(1000);
		executor.setThreadNamePrefix("stomp-inbound-");
		executor.initialize();
		return executor;
	}

	private static HandshakeInterceptor rejectTokenInQueryInterceptor() {
		return new HandshakeInterceptor() {
			@Override
			public boolean beforeHandshake(ServerHttpRequest request, ServerHttpResponse response,
					WebSocketHandler wsHandler, Map<String, Object> attributes) {
				MultiValueMap<String, String> params = UriComponentsBuilder.fromUri(request.getURI())
					.build()
					.getQueryParams();
				for (String name : params.keySet()) {
					if (FORBIDDEN_QUERY_PARAMS.contains(name.toLowerCase(java.util.Locale.ROOT))) {
						response.setStatusCode(HttpStatus.BAD_REQUEST);
						return false;
					}
				}
				return true;
			}

			@Override
			public void afterHandshake(ServerHttpRequest request, ServerHttpResponse response,
					WebSocketHandler wsHandler, Exception exception) {
			}
		};
	}
}
