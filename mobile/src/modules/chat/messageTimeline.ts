import type { ChatMessageItem, ConversationSummary, MessageStatus } from '@/types/contracts';

/**
 * Tin nhắn hiển thị trên timeline chat mobile, bổ sung `seq` (chuỗi thập phân từ API lịch sử W3-BE-02).
 * Giữ `seq` dạng chuỗi, tuyệt đối không ép sang `number` để tránh mất độ chính xác với số nguyên 64-bit.
 */
export interface TimelineMessageItem extends ChatMessageItem {
  seq?: string;
}

export const SEQ_PATTERN = /^[1-9][0-9]{0,18}$/;

/**
 * So sánh hai chuỗi `seq` thập phân dương (không có số 0 dẫn đầu).
 * Trả về số âm nếu `a < b`, `0` nếu bằng nhau, số dương nếu `a > b`.
 */
export function compareSeq(a: string, b: string): number {
  if (a.length !== b.length) return a.length - b.length;
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

/**
 * Xếp hạng thứ tự trên timeline:
 * - `0`: đã có `seq` từ máy chủ (xếp chính xác theo `seq` tăng dần).
 * - `1`: máy chủ đã lưu (frame realtime chưa kèm `seq`), xếp theo `sentAt`.
 * - `2`: tin cục bộ (`LOCAL_PENDING` / `ERROR`), luôn nằm cuối danh sách.
 */
function rankOf(message: TimelineMessageItem): number {
  if (message.seq && SEQ_PATTERN.test(message.seq)) return 0;
  return message.status === 'LOCAL_PENDING' || message.status === 'ERROR' ? 2 : 1;
}

function mergeMessageStatus(existing: MessageStatus | undefined, incoming: MessageStatus): MessageStatus {
  if (!existing) return incoming;
  // Không hạ cấp tin đã đọc về SENT_SERVER khi lịch sử hoặc frame cũ về sau.
  if (existing === 'READ' && incoming === 'SENT_SERVER') return 'READ';
  // Tin server xác nhận luôn ghi đè trạng thái LOCAL_PENDING / ERROR.
  if (
    (existing === 'LOCAL_PENDING' || existing === 'ERROR') &&
    (incoming === 'SENT_SERVER' || incoming === 'READ')
  ) {
    return incoming;
  }
  return incoming;
}

export function sortTimeline(messages: TimelineMessageItem[]): TimelineMessageItem[] {
  return messages
    .map((message, index) => ({ message, index, rank: rankOf(message) }))
    .sort((a, b) => {
      const byRank = a.rank - b.rank;
      if (byRank !== 0) return byRank;
      if (a.rank === 0 && a.message.seq && b.message.seq) {
        const bySeq = compareSeq(a.message.seq, b.message.seq);
        if (bySeq !== 0) return bySeq;
      } else if (a.rank === 1) {
        const timeA = Date.parse(a.message.sentAt);
        const timeB = Date.parse(b.message.sentAt);
        if (!Number.isNaN(timeA) && !Number.isNaN(timeB) && timeA !== timeB) {
          return timeA - timeB;
        }
      }
      return a.index - b.index;
    })
    .map((entry) => entry.message);
}

/**
 * Gộp danh sách tin nhắn hiện tại và tin nhắn mới theo `messageId`.
 * Không làm mất `seq`, `senderName` đã biết và không hạ cấp trạng thái `READ`.
 */
export function mergeTimelineMessages(
  current: TimelineMessageItem[],
  incoming: TimelineMessageItem[],
): TimelineMessageItem[] {
  if (incoming.length === 0) return current;

  const byId = new Map<string, TimelineMessageItem>();
  for (const item of current) {
    byId.set(item.messageId, item);
  }

  for (const item of incoming) {
    const existing = byId.get(item.messageId);
    if (!existing) {
      byId.set(item.messageId, item);
      continue;
    }

    byId.set(item.messageId, {
      ...existing,
      ...item,
      seq: item.seq ?? existing.seq,
      senderName: item.senderName ?? existing.senderName,
      status: mergeMessageStatus(existing.status, item.status),
    });
  }

  return sortTimeline(Array.from(byId.values()));
}

/**
 * Loại bỏ các tin đã lưu trên server nhưng cũ hơn `oldest` khi cần tải lại từ đầu
 * (vì giữa chúng và `oldest` có thể còn thiếu tin sau khi mất kết nối quá lâu).
 * Tin đang gửi hoặc gửi lỗi chỉ có ở máy này nên luôn được giữ lại.
 */
export function dropOlderThan(
  messages: TimelineMessageItem[],
  oldest: TimelineMessageItem,
): TimelineMessageItem[] {
  return messages.filter((message) => {
    if (rankOf(message) === 2) return true;
    if (
      message.seq &&
      oldest.seq &&
      SEQ_PATTERN.test(message.seq) &&
      SEQ_PATTERN.test(oldest.seq)
    ) {
      return compareSeq(message.seq, oldest.seq) >= 0;
    }

    const messageTime = Date.parse(message.sentAt);
    const oldestTime = Date.parse(oldest.sentAt);
    if (Number.isNaN(messageTime) || Number.isNaN(oldestTime)) {
      return true;
    }
    return messageTime >= oldestTime;
  });
}

export function formatMessageTime(isoString?: string): string {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}

export function formatConversationListTime(isoString?: string): string {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';

  const now = new Date();
  if (
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate()
  ) {
    return formatMessageTime(isoString);
  }

  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (
    date.getFullYear() === yesterday.getFullYear() &&
    date.getMonth() === yesterday.getMonth() &&
    date.getDate() === yesterday.getDate()
  ) {
    return 'Hôm qua';
  }

  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  return `${day}/${month}/${year}`;
}

export function getConversationSubtitle(conversation: ConversationSummary): string {
  return conversation.isGroup
    ? `Phòng ${conversation.id} · Nhóm`
    : `Phòng ${conversation.id} · Chat 1–1`;
}
