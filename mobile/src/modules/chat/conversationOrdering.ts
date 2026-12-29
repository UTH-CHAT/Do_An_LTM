import type { ConversationSummary } from '@/types/contracts';

import type { ApiConversationItem } from './chatApi';
import type { TimelineMessageItem } from './messageTimeline';

/**
 * Tiện ích sắp xếp danh sách hội thoại theo tin nhắn mới nhất và xác định mốc đã đọc
 * cho `W3-IOS-03` (bám sát API `W3-BE-01` và `W3-BE-06`).
 */

export interface OrderedConversationCandidate {
  summary: ConversationSummary;
  /** Thứ tự gốc trả về từ `GET /api/v1/conversations` (dùng giữ ổn định khi bằng nhau). */
  apiIndex: number;
  /** Bộ đếm tăng dần mỗi khi phòng nhận hoặc gửi tin realtime mới (xếp đúng khi trùng giây). */
  activityOrder: number;
}

function parseTimestampMs(isoString?: string): number | null {
  if (!isoString) return null;
  const parsed = Date.parse(isoString);
  return Number.isNaN(parsed) ? null : parsed;
}

function isServerConfirmed(message: TimelineMessageItem): boolean {
  return message.status === 'SENT_SERVER' || message.status === 'READ';
}

/**
 * Sắp xếp danh sách phòng chat:
 * - Phòng có hoạt động (có `lastMessageAt` hợp lệ hoặc `activityOrder > 0`) luôn xếp trước phòng trống.
 * - Giữa hai phòng có hoạt động: thời gian `lastMessageAt` mới hơn lên đầu; nếu cùng giây (hoặc thiếu giờ)
 *   thì ưu tiên `activityOrder` lớn hơn để phòng vừa gửi/nhận tin nhảy lên đầu ngay lập tức.
 * - Cuối cùng giữ nguyên thứ tự gốc từ Backend (`apiIndex`).
 */
export function sortConversationsByLatestActivity(
  candidates: OrderedConversationCandidate[],
): ConversationSummary[] {
  return [...candidates]
    .sort((a, b) => {
      const timeA = parseTimestampMs(a.summary.lastMessageAt);
      const timeB = parseTimestampMs(b.summary.lastMessageAt);
      const activeA = timeA !== null || a.activityOrder > 0;
      const activeB = timeB !== null || b.activityOrder > 0;

      if (activeA !== activeB) {
        return activeA ? -1 : 1;
      }

      if (!activeA && !activeB) {
        return a.apiIndex - b.apiIndex;
      }

      if (timeA !== null && timeB !== null && timeB !== timeA) {
        return timeB - timeA;
      }

      if (b.activityOrder !== a.activityOrder) {
        return b.activityOrder - a.activityOrder;
      }

      return a.apiIndex - b.apiIndex;
    })
    .map((candidate) => candidate.summary);
}

/**
 * Tìm `messageId` hợp lệ mới nhất để gửi frame STOMP `RECEIPT_UPDATE` (`status: "READ"`).
 * - Tuyệt đối bỏ qua tin `LOCAL_PENDING` / `ERROR` (chưa commit DB nên backend sẽ từ chối).
 * - Ưu tiên tin nhắn của người khác đã xác nhận trên server trong `messages`.
 * - Nếu chưa tải xong lịch sử, dự phòng dùng `apiRoom.lastMessage.messageId` để đánh dấu đã đọc sớm.
 */
export function resolveLatestReadTargetMessageId(
  messages: TimelineMessageItem[] | undefined,
  apiRoom: ApiConversationItem | undefined,
  currentUserId: string,
): string | null {
  if (messages && messages.length > 0) {
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      const item = messages[i];
      if (!item.isOwn && isServerConfirmed(item)) {
        return item.messageId;
      }
    }
  }

  if (
    apiRoom?.lastMessage &&
    (apiRoom.lastMessage.senderId !== currentUserId || (apiRoom.unreadCount ?? 0) > 0)
  ) {
    return apiRoom.lastMessage.messageId;
  }

  if ((apiRoom?.unreadCount ?? 0) > 0 && messages && messages.length > 0) {
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      const item = messages[i];
      if (isServerConfirmed(item)) {
        return item.messageId;
      }
    }
  }

  return null;
}

/**
 * Tính số tin chưa đọc còn lại sau khi chính tài khoản hiện tại đọc tới `receiptMessageId`
 * trên tab/thiết bị khác (đồng bộ `RECEIPT_UPDATE` từ `W3-BE-06`).
 * Trả về `null` nếu chưa tìm thấy `receiptMessageId` trong danh sách tin local (caller sẽ gọi API sync lại).
 */
export function computeRemainingUnreadAfterReceipt(
  messages: TimelineMessageItem[] | undefined,
  receiptMessageId: string,
): number | null {
  if (!messages || messages.length === 0) return null;

  const targetIdx = messages.findIndex((item) => item.messageId === receiptMessageId);
  if (targetIdx === -1) return null;

  let remaining = 0;
  for (let i = targetIdx + 1; i < messages.length; i += 1) {
    const item = messages[i];
    if (!item.isOwn && isServerConfirmed(item)) {
      remaining += 1;
    }
  }

  return remaining;
}
