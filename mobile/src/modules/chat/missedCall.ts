import type { IncomingCallStateEvent } from '@/services/realtime/websocket';
import type { ChatMessageItem } from '@/types/contracts';

/**
 * Kiểu dữ liệu và helper xử lý cuộc gọi nhỡ trong khung chat (`W4-AND-08`).
 * Bám theo hợp đồng signaling `W4-BE-04` (`docs/contracts/payloads/call.schema.json`).
 *
 * Lưu ý: `W4-BE-10` (lưu lịch sử cuộc gọi vào DB) chưa có nhánh trên remote.
 * Khi Backend chốt API lịch sử cuộc gọi nhỡ, chỉ cần parse về `MissedCallItem`
 * rồi nạp vào `mergeMissedCalls(...)` mà không cần sửa UI `ChatScreen`.
 */

export interface MissedCallItem {
  callId: string;
  conversationId: string;
  media: IncomingCallStateEvent['media'];
  callerId: string;
  calleeId: string;
  startedAt: string;
  endedAt: string;
  /** `true` nếu người dùng hiện tại là người nhận cuộc gọi (`calleeId`). */
  isIncoming: boolean;
}

export type ChatTimelineItem =
  | {
      kind: 'message';
      key: string;
      sentAt: string;
      message: ChatMessageItem;
    }
  | {
      kind: 'missed_call';
      key: string;
      sentAt: string;
      missedCall: MissedCallItem;
    };

function parseTimestampMs(isoString: string): number {
  const time = Date.parse(isoString);
  return Number.isNaN(time) ? Number.NaN : time;
}

/**
 * Chuyển sự kiện realtime `CALL_STATE` sang `MissedCallItem` nếu là cuộc gọi nhỡ hợp lệ.
 * Trả về `null` với các trạng thái khác (`RINGING`, `ACCEPTED`, `CANCELLED`, `REJECTED`, ...).
 */
export function parseMissedCallEvent(
  event: IncomingCallStateEvent,
  currentUserId?: string,
): MissedCallItem | null {
  if (event.state !== 'ENDED' || event.reason !== 'MISSED') {
    return null;
  }
  if (!event.endedAt || event.endedAt.length === 0) {
    return null;
  }
  if (currentUserId && event.callerId !== currentUserId && event.calleeId !== currentUserId) {
    return null;
  }

  return {
    callId: event.callId,
    conversationId: event.conversationId,
    media: event.media,
    callerId: event.callerId,
    calleeId: event.calleeId,
    startedAt: event.startedAt,
    endedAt: event.endedAt,
    isIncoming: currentUserId ? event.calleeId === currentUserId : true,
  };
}

function compareMissedCalls(a: MissedCallItem, b: MissedCallItem): number {
  const timeA = parseTimestampMs(a.endedAt);
  const timeB = parseTimestampMs(b.endedAt);
  if (!Number.isNaN(timeA) && !Number.isNaN(timeB) && timeA !== timeB) {
    return timeA - timeB;
  }
  if (Number.isNaN(timeA) && !Number.isNaN(timeB)) return 1;
  if (!Number.isNaN(timeA) && Number.isNaN(timeB)) return -1;
  if (a.callId === b.callId) return 0;
  return a.callId < b.callId ? -1 : 1;
}

/**
 * Gộp danh sách cuộc gọi nhỡ, chống trùng theo `callId` và sắp xếp theo `endedAt` tăng dần.
 */
export function mergeMissedCalls(
  current: MissedCallItem[],
  incoming: MissedCallItem[],
): MissedCallItem[] {
  if (incoming.length === 0) return current;

  const byId = new Map<string, MissedCallItem>();
  for (const item of current) {
    byId.set(item.callId, item);
  }

  let changed = false;
  for (const item of incoming) {
    const existing = byId.get(item.callId);
    if (
      existing &&
      existing.endedAt === item.endedAt &&
      existing.media === item.media &&
      existing.isIncoming === item.isIncoming
    ) {
      continue;
    }
    byId.set(item.callId, existing ? { ...existing, ...item } : item);
    changed = true;
  }

  if (!changed) return current;
  return Array.from(byId.values()).sort(compareMissedCalls);
}

/**
 * Trộn tin nhắn (giữ nguyên thứ tự `seq`) và cuộc gọi nhỡ theo mốc thời gian `endedAt`.
 * Tin cục bộ (`LOCAL_PENDING` / `ERROR`) vẫn giữ ở cuối danh sách theo quy ước `messageTimeline.ts`.
 */
export function buildChatTimelineItems(
  messages: ChatMessageItem[],
  missedCalls: MissedCallItem[],
): ChatTimelineItem[] {
  if (missedCalls.length === 0) {
    return messages.map((message) => ({
      kind: 'message',
      key: `msg:${message.messageId}`,
      sentAt: message.sentAt,
      message,
    }));
  }

  const sortedCalls = [...missedCalls].sort(compareMissedCalls);
  const result: ChatTimelineItem[] = [];
  let callIndex = 0;

  for (const message of messages) {
    const isLocalPendingOrError =
      message.status === 'LOCAL_PENDING' || message.status === 'ERROR';

    if (isLocalPendingOrError) {
      while (callIndex < sortedCalls.length) {
        const call = sortedCalls[callIndex++];
        result.push({
          kind: 'missed_call',
          key: `call:${call.callId}`,
          sentAt: call.endedAt,
          missedCall: call,
        });
      }
    } else {
      const messageTime = parseTimestampMs(message.sentAt);
      while (callIndex < sortedCalls.length) {
        const call = sortedCalls[callIndex];
        const callTime = parseTimestampMs(call.endedAt);
        if (!Number.isNaN(messageTime) && !Number.isNaN(callTime) && callTime < messageTime) {
          result.push({
            kind: 'missed_call',
            key: `call:${call.callId}`,
            sentAt: call.endedAt,
            missedCall: call,
          });
          callIndex += 1;
        } else {
          break;
        }
      }
    }

    result.push({
      kind: 'message',
      key: `msg:${message.messageId}`,
      sentAt: message.sentAt,
      message,
    });
  }

  while (callIndex < sortedCalls.length) {
    const call = sortedCalls[callIndex++];
    result.push({
      kind: 'missed_call',
      key: `call:${call.callId}`,
      sentAt: call.endedAt,
      missedCall: call,
    });
  }

  return result;
}

export function formatMissedCallLabel(item: MissedCallItem): string {
  if (item.isIncoming) {
    return item.media === 'VIDEO' ? 'Cuộc gọi video nhỡ' : 'Cuộc gọi thoại nhỡ';
  }
  return item.media === 'VIDEO' ? 'Cuộc gọi video không trả lời' : 'Cuộc gọi thoại không trả lời';
}
