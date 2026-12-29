package vn.edu.uth.chat.conversation;

import java.util.List;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;

public class ConversationDtos {

	public record CreateDirectRequest(
		@NotBlank(message = "targetUserId is required")
		String targetUserId
	) {}

	public record CreateGroupRequest(
		@NotBlank(message = "Group name is required")
		@Size(max = 100, message = "Group name must be at most 100 characters")
		String name,
		@NotEmpty(message = "memberIds must not be empty")
		List<String> memberIds
	) {}

	public record AddMembersRequest(
		@NotEmpty(message = "userIds must not be empty")
		List<String> userIds
	) {}
}