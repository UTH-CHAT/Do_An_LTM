package vn.edu.uth.chat.user;

public record UserSearchResponse(
    Long id,
    String username,
    String displayName,
    String role,
    String status
) {}