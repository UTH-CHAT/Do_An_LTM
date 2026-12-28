package vn.edu.uth.chat.user;

public record UserSearchResponse(
    String id,
    String code,
    String displayName
) {}