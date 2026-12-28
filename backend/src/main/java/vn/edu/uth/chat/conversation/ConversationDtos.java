package vn.edu.uth.chat.conversation;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;

public class ConversationDtos {

    public record CreateDirectRequest(
        @NotNull(message = "targetUserId is required")
        Long targetUserId
    ) {}

    public record CreateGroupRequest(
        @NotBlank(message = "Group name is required")
        @Size(max = 100, message = "Group name must be at most 100 characters")
        String name,
        @NotEmpty(message = "memberIds must not be empty")
        List<Long> memberIds
    ) {}

    public record AddMembersRequest(
        @NotEmpty(message = "userIds must not be empty")
        List<Long> userIds
    ) {}

    public record MemberSummary(
        Long id,
        String username,
        String displayName
    ) {}

    public record ConversationDetailResponse(
        Long id,
        String name,
        String type,
        Instant createdAt,
        List<MemberSummary> members
    ) {}
}
