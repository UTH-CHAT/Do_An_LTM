package vn.edu.uth.chat.conversation;

import java.time.Instant;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/** Một dòng trong bảng {@code conversations} (xem V1__init_schema.sql). */
@Entity
@Table(name = "conversations")
public class Conversation {

	@Id
	private Long id;

	@Column(length = 100)
	private String name;

	@Column(nullable = false, length = 20)
	private String type;

	@Column(name = "created_at")
	private Instant createdAt;

	protected Conversation() {
		// JPA cần constructor rỗng.
	}

	public Conversation(Long id, String name, String type, Instant createdAt) {
		this.id = id;
		this.name = name;
		this.type = type;
		this.createdAt = createdAt;
	}

	public Long getId() {
		return id;
	}

	public String getName() {
		return name;
	}

	public String getType() {
		return type;
	}

	public Instant getCreatedAt() {
		return createdAt;
	}
}
