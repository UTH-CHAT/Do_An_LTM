package vn.edu.uth.chat.common.error;

/**
 * Thân phản hồi lỗi, đúng schema {@code ApiError} trong contract: chỉ ba trường, không thêm trường khác.
 *
 * @param code      mã lỗi để client phân nhánh
 * @param message   thông báo an toàn để hiển thị, không lộ chi tiết nội bộ
 * @param requestId UUID do server cấp, trùng header {@code X-Request-Id}
 */
public record ApiError(ErrorCode code, String message, String requestId) {
}
