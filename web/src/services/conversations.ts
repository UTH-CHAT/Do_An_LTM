import type { AvatarKind, ConversationItem } from '@/data/mockChat';
import { formatAttachmentPreviewText } from './attachments';
import type { AuthenticatedAccount } from './login';
import { authorizedFetch } from './session';

const REQUEST_TIMEOUT_MS = 10_000;
const SEQ_PATTERN = /^(0|[1-9][0-9]{0,18})$/;
/** Tiền tố giúp id phòng thật không bao giờ trùng id phòng giả trong localStorage. */
const REALTIME_PREFIX = 'srv:';

export const AVATAR_PALETTE: AvatarKind[] = [
  'person-teal',
  'person-blue',
  'person-pink',
  'person-amber',
];

export interface ConversationMemberSummary {
  id: string;
  identifier: string;
  displayName: string;
  lastReadSeq?: string;
}

export interface ConversationLastMessage {
  messageId: string;
  senderId: string;
  senderDisplayName: string;
  text: string;
  sentAt: string;
}

export interface ConversationSummary {
  id: string;
  name: string | null;
  type: 'DIRECT' | 'GROUP' | string;
  members: ConversationMemberSummary[];
  lastMessage: ConversationLastMessage | null;
  unreadCount: number;
}

export interface UserSearchItem {
  id: string;
  identifier: string;
  displayName: string;
}

export function isRealtimeRoom(conversationId: string): boolean {
  return conversationId.startsWith(REALTIME_PREFIX);
}

export function toRoomId(serverId: string): string {
  return REALTIME_PREFIX + serverId;
}

export function toServerId(roomId: string): string {
  return roomId.slice(REALTIME_PREFIX.length);
}

export function pickAvatarKind(seed: string): AvatarKind {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  return AVATAR_PALETTE[Math.abs(hash) % AVATAR_PALETTE.length];
}

export function getInitialsFromName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '#';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function toConversationItem(
  summary: ConversationSummary,
  account: AuthenticatedAccount,
): ConversationItem {
  const isGroup = summary.type === 'GROUP';
  const peer = !isGroup
    ? summary.members.find((member) => member.id !== account.id) ?? summary.members[0]
    : undefined;
  const displayName = isGroup
    ? summary.name?.trim() || `Nhóm #${summary.id}`
    : peer?.displayName?.trim() || peer?.identifier || `Phòng #${summary.id}`;
  const last = summary.lastMessage;
  const previewText = last ? formatAttachmentPreviewText(last.text) : '';
  const preview = last
    ? `${last.senderId === account.id ? 'Bạn' : last.senderDisplayName}: ${previewText}`
    : 'Chưa có tin nhắn mới';

  return {
    id: toRoomId(summary.id),
    name: displayName,
    preview,
    time: last?.sentAt ?? '',
    isGroup,
    avatarKind: isGroup ? 'users' : pickAvatarKind(peer?.id ?? summary.id),
    memberCount: summary.members.length,
    unread: summary.unreadCount > 0 ? summary.unreadCount : undefined,
  };
}

export function describeSenderFromMembers(
  members: readonly ConversationMemberSummary[] | undefined,
  senderId: string,
) {
  const sender = members?.find((member) => member.id === senderId);
  const name = sender?.displayName?.trim() || sender?.identifier || `Thành viên #${senderId}`;
  return {
    senderName: name,
    senderInitials: sender ? getInitialsFromName(name) : '#',
    senderAvatar: pickAvatarKind(senderId),
  };
}

async function readErrorMessage(response: Response, fallback: string): Promise<string> {
  try {
    const body = (await response.json()) as { message?: unknown } | null;
    if (typeof body?.message === 'string' && body.message.trim()) {
      return body.message.trim();
    }
  } catch {
    // Ignore parse failure
  }
  return fallback;
}

export async function fetchConversations(signal: AbortSignal): Promise<ConversationSummary[]> {
  const response = await authorizedFetch('/api/v1/conversations', {
    cache: 'no-store',
    signal,
    timeoutMs: REQUEST_TIMEOUT_MS,
  });
  if (!response.ok) {
    throw new Error(await readErrorMessage(response, 'Không thể tải danh sách phòng chat.'));
  }
  const data = (await response.json()) as { items?: ConversationSummary[] };
  return Array.isArray(data?.items) ? data.items : [];
}

export async function searchUsers(
  query: string,
  signal: AbortSignal,
  limit = 20,
): Promise<UserSearchItem[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];
  const params = new URLSearchParams({ q: trimmed, limit: String(limit) });
  const response = await authorizedFetch(`/api/v1/users/search?${params.toString()}`, {
    cache: 'no-store',
    signal,
    timeoutMs: REQUEST_TIMEOUT_MS,
  });
  if (!response.ok) {
    throw new Error(await readErrorMessage(response, 'Không thể tìm kiếm người dùng.'));
  }
  const items = (await response.json()) as UserSearchItem[];
  return Array.isArray(items) ? items : [];
}

export async function createOrGetDirectConversation(
  targetUserId: string,
  signal: AbortSignal,
): Promise<ConversationSummary> {
  const response = await authorizedFetch('/api/v1/conversations/direct', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ targetUserId }),
    signal,
    timeoutMs: REQUEST_TIMEOUT_MS,
  });
  if (!response.ok) {
    throw new Error(await readErrorMessage(response, 'Không thể tạo cuộc trò chuyện 1-1.'));
  }
  return (await response.json()) as ConversationSummary;
}

export async function createGroupConversation(
  name: string,
  memberIds: string[],
  signal: AbortSignal,
): Promise<ConversationSummary> {
  const response = await authorizedFetch('/api/v1/conversations/group', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: name.trim(), memberIds }),
    signal,
    timeoutMs: REQUEST_TIMEOUT_MS,
  });
  if (!response.ok) {
    throw new Error(await readErrorMessage(response, 'Không thể tạo nhóm chat.'));
  }
  return (await response.json()) as ConversationSummary;
}

export async function addGroupMembers(
  serverId: string,
  userIds: string[],
  signal: AbortSignal,
): Promise<ConversationSummary> {
  const response = await authorizedFetch(`/api/v1/conversations/${serverId}/members`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userIds }),
    signal,
    timeoutMs: REQUEST_TIMEOUT_MS,
  });
  if (!response.ok) {
    throw new Error(await readErrorMessage(response, 'Không thể thêm thành viên vào nhóm.'));
  }
  return (await response.json()) as ConversationSummary;
}

export async function leaveGroupConversation(
  serverId: string,
  signal: AbortSignal,
): Promise<void> {
  const response = await authorizedFetch(`/api/v1/conversations/${serverId}/leave`, {
    method: 'POST',
    signal,
    timeoutMs: REQUEST_TIMEOUT_MS,
  });
  if (!response.ok && response.status !== 204) {
    throw new Error(await readErrorMessage(response, 'Không thể rời nhóm chat.'));
  }
}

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
