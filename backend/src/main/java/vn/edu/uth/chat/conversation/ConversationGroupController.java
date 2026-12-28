package vn.edu.uth.chat.conversation;

import jakarta.validation.Valid;
import java.security.Principal;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import vn.edu.uth.chat.conversation.ConversationDtos.AddMembersRequest;
import vn.edu.uth.chat.conversation.ConversationDtos.ConversationDetailResponse;
import vn.edu.uth.chat.conversation.ConversationDtos.CreateDirectRequest;
import vn.edu.uth.chat.conversation.ConversationDtos.CreateGroupRequest;

@RestController
@RequestMapping("/api/conversations")
public class ConversationGroupController {

    private final ConversationGroupService service;

    public ConversationGroupController(ConversationGroupService service) {
        this.service = service;
    }

    @PostMapping("/direct")
    public ResponseEntity<ConversationDetailResponse> createDirect(
            @Valid @RequestBody CreateDirectRequest request,
            Principal principal
    ) {
        Long currentUserId = service.getCurrentUserId(principal.getName());
        var result = service.createOrGetDirect(currentUserId, request.targetUserId());
        return ResponseEntity
            .status(result.created() ? HttpStatus.CREATED : HttpStatus.OK)
            .body(result.conversation());
    }

    @PostMapping("/group")
    public ResponseEntity<ConversationDetailResponse> createGroup(
            @Valid @RequestBody CreateGroupRequest request,
            Principal principal
    ) {
        Long currentUserId = service.getCurrentUserId(principal.getName());
        ConversationDetailResponse created = service.createGroup(currentUserId, request.name(), request.memberIds());
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @PostMapping("/{id}/members")
    public ResponseEntity<ConversationDetailResponse> addMembers(
            @PathVariable Long id,
            @Valid @RequestBody AddMembersRequest request,
            Principal principal
    ) {
        Long currentUserId = service.getCurrentUserId(principal.getName());
        return ResponseEntity.ok(service.addMembers(currentUserId, id, request.userIds()));
    }

    @PostMapping("/{id}/leave")
    public ResponseEntity<Void> leaveGroup(
            @PathVariable Long id,
            Principal principal
    ) {
        Long currentUserId = service.getCurrentUserId(principal.getName());
        service.leaveGroup(currentUserId, id);
        return ResponseEntity.noContent().build();
    }
}
