package vn.edu.uth.chat;

import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.ActiveProfiles;

import vn.edu.uth.chat.common.error.ErrorProbeController;

/**
 * Lớp cha cho test tích hợp: khởi động toàn bộ ứng dụng với MySQL trong Docker.
 * Mọi lớp con dùng chung một context nên container chỉ khởi động một lần.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Import({ TestcontainersConfiguration.class, ErrorProbeController.class })
public abstract class IntegrationTest {
}
