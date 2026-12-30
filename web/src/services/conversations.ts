import { authorizedFetch } from './session';

/** Đọc trạng thái chưa đọc và mốc đã đọc của các thành viên từ `GET /api/v1/conversations`. */

const REQUEST_TIMEOUT_MS = 10_000;
const SEQ_PATTERN = /^(0|[1-9][0-9]{0,18})$/;

export interface ConversationReadState {
  conversationId: string;
  unreadCount: number;
  /** Map `userId -> lastReadSeq` (chuỗi thập phân). */
  memberReadSeq: Record<string, string>;
}

export async function fetchConversationReadStates(
  signal: AbortSignal,
): Promise<ConversationReadState[] | null> {
  try {
    const response = await authorizedFetch('/api/v1/conversations', {
      cache: 'no-store',
      signal,
      timeoutMs: REQUEST_TIMEOUT_MS,
    });
    if (!response.ok) return null;

    const data = (await response.json()) as { items?: unknown } | null;
    if (!Array.isArray(data?.items)) return null;

    const results: ConversationReadState[] = [];
    for (const raw of data.items) {
      if (raw === null || typeof raw !== 'object') continue;
      const item = raw as Record<string, unknown>;
      if (typeof item.id !== 'string') continue;
      const unreadCount =
        typeof item.unreadCount === 'number' && Number.isFinite(item.unreadCount) && item.unreadCount >= 0
          ? item.unreadCount
          : 0;
      const memberReadSeq: Record<string, string> = {};
      if (Array.isArray(item.members)) {
        for (const rawMember of item.members) {
          if (rawMember === null || typeof rawMember !== 'object') continue;
          const member = rawMember as Record<string, unknown>;
          if (
            typeof member.id === 'string' &&
            typeof member.lastReadSeq === 'string' &&
            SEQ_PATTERN.test(member.lastReadSeq)
          ) {
            memberReadSeq[member.id] = member.lastReadSeq;
          }
        }
      }
      results.push({ conversationId: item.id, unreadCount, memberReadSeq });
    }
    return results;
  } catch {
    return null;
  }
}
