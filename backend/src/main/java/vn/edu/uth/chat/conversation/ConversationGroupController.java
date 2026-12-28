package vn.edu.uth.chat.conversation;

import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;
import vn.edu.uth.chat.conversation.ConversationDtos.AddMembersRequest;
import vn.edu.uth.chat.conversation.ConversationDtos.ConversationDetailResponse;
import vn.edu.uth.chat.conversation.ConversationDtos.CreateDirectRequest;
import vn.edu.uth.chat.conversation.ConversationDtos.CreateGroupRequest;

@RestController
@RequestMapping("/api/v1/conversations")
public class ConversationGroupController {

    private final ConversationGroupService service;

    public ConversationGroupController(ConversationGroupService service) {
        this.service = service;
    }

    private long parseCurrentUserId(Authentication authentication) {
        if (authentication == null || authentication.getName() == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Unauthorized");
        }
        try {
            return Long.parseLong(authentication.getName());
        } catch (NumberFormatException ex) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid user id in token");
        }
    }

    @PostMapping("/direct")
    public ResponseEntity<ConversationDetailResponse> createDirect(
            @Valid @RequestBody CreateDirectRequest request,
            Authentication authentication
    ) {
        long currentUserId = parseCurrentUserId(authentication);
        var result = service.createOrGetDirect(currentUserId, request.targetUserId());
        return ResponseEntity
            .status(result.created() ? HttpStatus.CREATED : HttpStatus.OK)
            .body(result.conversation());
    }

    @PostMapping("/group")
    public ResponseEntity<ConversationDetailResponse> createGroup(
            @Valid @RequestBody CreateGroupRequest request,
            Authentication authentication
    ) {
        long currentUserId = parseCurrentUserId(authentication);
        ConversationDetailResponse created = service.createGroup(currentUserId, request.name(), request.memberIds());
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @PostMapping("/{id}/members")
    public ResponseEntity<ConversationDetailResponse> addMembers(
            @PathVariable String id,
            @Valid @RequestBody AddMembersRequest request,
            Authentication authentication
    ) {
        long currentUserId = parseCurrentUserId(authentication);
        return ResponseEntity.ok(service.addMembers(currentUserId, id, request.userIds()));
    }

    @PostMapping("/{id}/leave")
    public ResponseEntity<Void> leaveGroup(
            @PathVariable String id,
            Authentication authentication
    ) {
        long currentUserId = parseCurrentUserId(authentication);
        service.leaveGroup(currentUserId, id);
        return ResponseEntity.noContent().build();
    }
}