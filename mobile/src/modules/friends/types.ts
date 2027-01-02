/**
 * Kiểu dữ liệu dùng chung cho module Bạn bè / Danh bạ (W4-AND-01).
 * Thiết kế sẵn sàng để nối API kết bạn từ Backend (`W4-BE-02`).
 */
export interface FriendItem {
  id: string;
  identifier: string;
  displayName: string;
  /** Thông tin phụ dưới tên (ví dụ chức vụ / khoa / phòng / MSSV). */
  subtitle?: string;
  isOnline?: boolean;
}
