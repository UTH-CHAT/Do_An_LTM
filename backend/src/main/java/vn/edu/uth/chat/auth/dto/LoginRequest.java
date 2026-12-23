package vn.edu.uth.chat.auth.dto;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

@JsonIgnoreProperties(ignoreUnknown = false)
public record LoginRequest(
        @NotBlank(message = "identifier không được để trống")
        @Size(min = 1, max = 254, message = "identifier tối đa 254 ký tự")
        @Pattern(regexp = "^(?=.*\\S)[^@]+$", message = "identifier không hợp lệ")
        String identifier,

        @NotBlank(message = "password không được để trống")
        @Size(min = 1, max = 256, message = "password tối đa 256 ký tự")
        String password,

        @NotNull(message = "rememberMe là bắt buộc")
        Boolean rememberMe
) {
    public String normalizedIdentifier() {
        return identifier == null ? null : identifier.trim();
    }
}
