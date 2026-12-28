package vn.edu.uth.chat.conversation;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;
import vn.edu.uth.chat.conversation.ConversationDtos.MemberSummary;

import java.time.Instant;
import java.util.List;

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

    public record MemberSummary(
        String id,
        String identifier,
        String displayName
    ) {}

    public record ConversationDetailResponse(
        String id,
        String name,
        String type,
        Instant createdAt,
        List<MemberSummary> members,
        Object lastMessage,
        long unreadCount,
        long lastReadSeq
    ) {}
}
