package vn.edu.uth.chat.user;

public record UserSearchResponse(
    String id,
    String identifier,
    String displayName
) {}