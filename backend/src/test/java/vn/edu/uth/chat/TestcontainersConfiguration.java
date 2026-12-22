package vn.edu.uth.chat;

import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.context.annotation.Bean;
import org.testcontainers.mysql.MySQLContainer;
import org.testcontainers.utility.DockerImageName;

/**
 * Test chạy với MySQL thật trong Docker (cùng bản mysql:8.0 với infra/docker-compose.yml).
 * Cần Docker Desktop đang chạy. Không đụng tới MySQL dev trên cổng 3306.
 */
@TestConfiguration(proxyBeanMethods = false)
public class TestcontainersConfiguration {

	@Bean
	@ServiceConnection
	MySQLContainer mysqlContainer() {
		return new MySQLContainer(DockerImageName.parse("mysql:8.0"));
	}

}
