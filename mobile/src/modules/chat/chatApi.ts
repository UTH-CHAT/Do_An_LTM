import { apiRequest, type ApiResponse } from '@/services/api/client';
import { AppApiError } from '@/services/api/errors';
import type { CurrentUser } from '@/types/contracts';

import { SEQ_PATTERN, compareSeq } from './messageTimeline';

/**
 * REST client cho API danh sách phòng (`W3-BE-01`), lịch sử tin nhắn (`W3-BE-02`),
 * đồng bộ tin nhắn bị lỡ (`W3-BE-04`) và tìm kiếm / tạo phòng (`W3-BE-07`).
 * Bám sát `docs/contracts/openapi.yaml` trên `dev/backend`.
 */

export interface ApiConversationMember {
  id: string;
  identifier: string;
  displayName: string;
  lastReadSeq?: string;
}

export interface ApiConversationLastMessage {
  messageId: string;
  senderId: string;
  senderDisplayName: string;
  text: string;
  sentAt: string | null;
}

export interface ApiConversationItem {
  id: string;
  name: string | null;
  type: 'DIRECT' | 'GROUP';
  members: ApiConversationMember[];
  lastMessage: ApiConversationLastMessage | null;
  unreadCount?: number;
}

export interface ApiMessageItem {
  messageId: string;
  conversationId: string;
  senderId: string;
  seq: string;
  text: string;
  sentAt: string;
}

export interface ApiMessagePage {
  items: ApiMessageItem[];
  nextCursor: string | null;
  resumeCursor?: string;
}

const DEFAULT_HISTORY_LIMIT = 50;
const MIN_HISTORY_LIMIT = 1;
const MAX_HISTORY_LIMIT = 100;
const MAX_CURSOR_LENGTH = 2048;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0;
}

function parseMember(value: unknown): ApiConversationMember | null {
  if (!isRecord(value)) return null;
  if (
    !isNonEmptyString(value.id) ||
    !isNonEmptyString(value.identifier) ||
    typeof value.displayName !== 'string'
  ) {
    return null;
  }

  if (value.lastReadSeq !== undefined && typeof value.lastReadSeq !== 'string') {
    return null;
  }

  return {
    id: value.id,
    identifier: value.identifier,
    displayName: value.displayName,
    ...(typeof value.lastReadSeq === 'string' ? { lastReadSeq: value.lastReadSeq } : {}),
  };
}

function parseLastMessage(value: unknown): ApiConversationLastMessage | null | undefined {
  if (value === null) return null;
  if (!isRecord(value)) return undefined;
  if (
    !isNonEmptyString(value.messageId) ||
    !isNonEmptyString(value.senderId) ||
    typeof value.senderDisplayName !== 'string' ||
    typeof value.text !== 'string' ||
    (value.sentAt !== null && typeof value.sentAt !== 'string')
  ) {
    return undefined;
  }

  return {
    messageId: value.messageId,
    senderId: value.senderId,
    senderDisplayName: value.senderDisplayName,
    text: value.text,
    sentAt: value.sentAt,
  };
}

function parseConversationItem(value: unknown): ApiConversationItem | null {
  if (!isRecord(value)) return null;
  if (!isNonEmptyString(value.id)) return null;
  if (value.type !== 'DIRECT' && value.type !== 'GROUP') return null;
  if (value.name !== null && typeof value.name !== 'string') return null;
  if (!Array.isArray(value.members)) return null;

  const members: ApiConversationMember[] = [];
  for (const rawMember of value.members) {
    const member = parseMember(rawMember);
    if (!member) return null;
    members.push(member);
  }

  const lastMessage = parseLastMessage(value.lastMessage);
  if (lastMessage === undefined) return null;

  if (value.unreadCount !== undefined) {
    if (
      typeof value.unreadCount !== 'number' ||
      !Number.isInteger(value.unreadCount) ||
      value.unreadCount < 0
    ) {
      return null;
    }
  }

  return {
    id: value.id,
    name: value.name,
    type: value.type,
    members,
    lastMessage,
    ...(typeof value.unreadCount === 'number' ? { unreadCount: value.unreadCount } : {}),
  };
}

function parseMessageItem(value: unknown, expectedConversationId: string): ApiMessageItem | null {
  if (!isRecord(value)) return null;
  if (
    !isNonEmptyString(value.messageId) ||
    value.conversationId !== expectedConversationId ||
    !isNonEmptyString(value.senderId) ||
    typeof value.seq !== 'string' ||
    !SEQ_PATTERN.test(value.seq) ||
    typeof value.text !== 'string' ||
    typeof value.sentAt !== 'string'
  ) {
    return null;
  }

  return {
    messageId: value.messageId,
    conversationId: value.conversationId,
    senderId: value.senderId,
    seq: value.seq,
    text: value.text,
    sentAt: value.sentAt,
  };
}

function clampHistoryLimit(limit?: number): number {
  if (limit === undefined || !Number.isFinite(limit)) {
    return DEFAULT_HISTORY_LIMIT;
  }
  const rounded = Math.floor(limit);
  return Math.max(MIN_HISTORY_LIMIT, Math.min(MAX_HISTORY_LIMIT, rounded));
}

export async function fetchConversations(bearerToken: string): Promise<ApiConversationItem[]> {
  const response = await apiRequest<unknown>('/conversations', {
    method: 'GET',
    bearerToken,
  });

  if (!isRecord(response.data) || !Array.isArray(response.data.items)) {
    throw new AppApiError({
      kind: 'invalid_response',
      status: response.status,
      requestId: response.requestId,
      message: 'Dữ liệu danh sách hội thoại không đúng định dạng.',
    });
  }

  const items: ApiConversationItem[] = [];
  for (const rawItem of response.data.items) {
    const item = parseConversationItem(rawItem);
    if (!item) {
      throw new AppApiError({
        kind: 'invalid_response',
        status: response.status,
        requestId: response.requestId,
        message: 'Dữ liệu danh sách hội thoại không đúng định dạng.',
      });
    }
    items.push(item);
  }

  return items;
}

function parseMessagePage(
  response: ApiResponse<unknown>,
  conversationId: string,
  errorMessage: string,
): ApiMessagePage {
  if (!isRecord(response.data) || !Array.isArray(response.data.items)) {
    throw new AppApiError({
      kind: 'invalid_response',
      status: response.status,
      requestId: response.requestId,
      message: errorMessage,
    });
  }

  const items: ApiMessageItem[] = [];
  for (const rawItem of response.data.items) {
    const item = parseMessageItem(rawItem, conversationId);
    if (!item) {
      throw new AppApiError({
        kind: 'invalid_response',
        status: response.status,
        requestId: response.requestId,
        message: errorMessage,
      });
    }
    items.push(item);
  }

  const nextCursor = response.data.nextCursor;
  if (nextCursor !== null && !isNonEmptyString(nextCursor)) {
    throw new AppApiError({
      kind: 'invalid_response',
      status: response.status,
      requestId: response.requestId,
      message: errorMessage,
    });
  }

  // Backend trả `resumeCursor: null` ở trang lịch sử cũ (`beforeCursor != null`)
  // và ở trang giữa của `/messages/sync` khi còn `nextCursor`.
  const resumeCursor = response.data.resumeCursor;
  if (
    resumeCursor !== undefined &&
    resumeCursor !== null &&
    !isNonEmptyString(resumeCursor)
  ) {
    throw new AppApiError({
      kind: 'invalid_response',
      status: response.status,
      requestId: response.requestId,
      message: errorMessage,
    });
  }

  return {
    items,
    nextCursor,
    ...(typeof resumeCursor === 'string' ? { resumeCursor } : {}),
  };
}

export interface FetchConversationMessagesOptions {
  bearerToken: string;
  limit?: number;
  beforeCursor?: string | null;
}

export async function fetchConversationMessages(
  conversationId: string,
  options: FetchConversationMessagesOptions,
): Promise<ApiMessagePage> {
  const limit = clampHistoryLimit(options.limit);
  const queryParts = [`limit=${encodeURIComponent(String(limit))}`];
  if (options.beforeCursor) {
    queryParts.push(`beforeCursor=${encodeURIComponent(options.beforeCursor)}`);
  }

  const path = `/conversations/${encodeURIComponent(conversationId)}/messages?${queryParts.join('&')}`;
  const response = await apiRequest<unknown>(path, {
    method: 'GET',
    bearerToken: options.bearerToken,
  });

  return parseMessagePage(
    response,
    conversationId,
    'Dữ liệu lịch sử tin nhắn không đúng định dạng.',
  );
}

export interface SyncConversationMessagesOptions {
  bearerToken: string;
  afterCursor: string;
  limit?: number;
}

/**
 * Đồng bộ tin nhắn tăng dần sau mốc `afterCursor` (`W3-BE-04`:
 * `GET /api/v1/conversations/{conversationId}/messages/sync`).
 */
export async function syncConversationMessages(
  conversationId: string,
  options: SyncConversationMessagesOptions,
): Promise<ApiMessagePage> {
  const afterCursor = options.afterCursor.trim();
  if (!afterCursor || afterCursor.length > MAX_CURSOR_LENGTH) {
    throw new AppApiError({
      kind: 'http',
      status: 400,
      code: 'INVALID_REQUEST',
      message: 'Con trỏ đồng bộ không hợp lệ.',
    });
  }

  const limit = clampHistoryLimit(options.limit);
  const path =
    `/conversations/${encodeURIComponent(conversationId)}/messages/sync` +
    `?afterCursor=${encodeURIComponent(afterCursor)}&limit=${encodeURIComponent(String(limit))}`;
  const response = await apiRequest<unknown>(path, {
    method: 'GET',
    bearerToken: options.bearerToken,
  });

  return parseMessagePage(
    response,
    conversationId,
    'Dữ liệu đồng bộ tin nhắn không đúng định dạng.',
  );
}

export function resolveConversationDisplayName(
  room: ApiConversationItem,
  currentUserId: string,
): string {
  if (room.type === 'DIRECT') {
    const peer = room.members.find((member) => member.id !== currentUserId);
    if (peer) {
      return peer.displayName.trim() || peer.identifier;
    }
    return room.name?.trim() || `Phòng ${room.id}`;
  }

  return room.name?.trim() || `Nhóm ${room.id}`;
}

export function resolveMemberDisplayName(
  room: ApiConversationItem | undefined,
  currentUser: CurrentUser | null,
  senderId: string,
): string {
  if (currentUser && senderId === currentUser.id) {
    return currentUser.displayName;
  }

  const member = room?.members.find((item) => item.id === senderId);
  if (member) {
    return member.displayName.trim() || member.identifier;
  }

  if (room?.lastMessage?.senderId === senderId && room.lastMessage.senderDisplayName.trim()) {
    return room.lastMessage.senderDisplayName.trim();
  }

  return `Thành viên #${senderId}`;
}

export function getMaxOtherMemberReadSeq(
  room: ApiConversationItem | undefined,
  currentUserId: string,
): string | null {
  if (!room) return null;

  let maxSeq: string | null = null;
  for (const member of room.members) {
    if (member.id === currentUserId) continue;
    const seq = member.lastReadSeq;
    if (!seq || !SEQ_PATTERN.test(seq)) continue;
    if (maxSeq === null || compareSeq(seq, maxSeq) > 0) {
      maxSeq = seq;
    }
  }

  return maxSeq;
}

/**
 * Tìm kiếm người dùng theo tên hoặc MSSV (`W3-BE-07`: `GET /api/v1/users/search`).
 * Backend yêu cầu `q` tối thiểu 2 ký tự và tự loại trừ người dùng hiện tại.
 */
export interface ApiDirectoryUser {
  id: string;
  identifier: string;
  displayName: string;
  roleLabel?: string;
}

const DEFAULT_USER_SEARCH_LIMIT = 20;
const MIN_USER_SEARCH_LIMIT = 1;
const MAX_USER_SEARCH_LIMIT = 50;

function parseDirectoryUser(value: unknown): ApiDirectoryUser | null {
  if (!isRecord(value)) return null;
  if (
    !isNonEmptyString(value.id) ||
    !isNonEmptyString(value.identifier) ||
    typeof value.displayName !== 'string'
  ) {
    return null;
  }

  return {
    id: value.id,
    identifier: value.identifier,
    displayName: value.displayName,
  };
}

export interface SearchUsersOptions {
  bearerToken: string;
  limit?: number;
}
export async function searchUsers(
  query: string,
  options: SearchUsersOptions,
): Promise<ApiDirectoryUser[]> {
  const keyword = query.trim();
  if (keyword.length < 2) {
    return [];
  }

  const rawLimit =
    options.limit !== undefined && Number.isFinite(options.limit)
      ? Math.floor(options.limit)
      : DEFAULT_USER_SEARCH_LIMIT;
  const limit = Math.max(MIN_USER_SEARCH_LIMIT, Math.min(MAX_USER_SEARCH_LIMIT, rawLimit));

  const path = `/users/search?q=${encodeURIComponent(keyword)}&limit=${encodeURIComponent(String(limit))}`;
  const response = await apiRequest<unknown>(path, {
    method: 'GET',
    bearerToken: options.bearerToken,
  });

  if (!Array.isArray(response.data)) {
    throw new AppApiError({
      kind: 'invalid_response',
      status: response.status,
      requestId: response.requestId,
      message: 'Dữ liệu tìm kiếm người dùng không đúng định dạng.',
    });
  }

  const users: ApiDirectoryUser[] = [];
  for (const rawUser of response.data) {
    const user = parseDirectoryUser(rawUser);
    if (!user) {
      throw new AppApiError({
        kind: 'invalid_response',
        status: response.status,
        requestId: response.requestId,
        message: 'Dữ liệu tìm kiếm người dùng không đúng định dạng.',
      });
    }
    users.push(user);
  }

  return users;
}

export interface CreateGroupConversationInput {
  name: string;
  memberIds: string[];
}

/**
 * Tạo phòng chat nhóm mới (`W3-BE-07`: `POST /api/v1/conversations/group`).
 * Server tự thêm người dùng hiện tại vào danh sách thành viên.
 */
export async function createGroupConversation(
  input: CreateGroupConversationInput,
  bearerToken: string,
): Promise<ApiConversationItem> {
  const response = await apiRequest<unknown>('/conversations/group', {
    method: 'POST',
    bearerToken,
    body: {
      name: input.name.trim(),
      memberIds: input.memberIds,
    },
  });

  const created = parseConversationItem(response.data);
  if (!created) {
    throw new AppApiError({
      kind: 'invalid_response',
      status: response.status,
      requestId: response.requestId,
      message: 'Dữ liệu nhóm vừa tạo không đúng định dạng.',
    });
  }

  return created;
}

/**
 * Tạo mới hoặc lấy lại phòng chat 1-1 (`W3-BE-07`: `POST /api/v1/conversations/direct`).
 * Server trả về 200 nếu phòng đã tồn tại, 201 nếu tạo mới (cùng cấu trúc ApiConversationItem).
 */
export async function createOrGetDirectConversation(
  targetUserId: string,
  bearerToken: string,
): Promise<ApiConversationItem> {

  const response = await apiRequest<unknown>('/conversations/direct', {
    method: 'POST',
    bearerToken,
    body: {
      targetUserId: targetUserId.trim(),
    },
  });

  const conversation = parseConversationItem(response.data);
  if (!conversation) {
    throw new AppApiError({
      kind: 'invalid_response',
      status: response.status,
      requestId: response.requestId,
      message: 'Dữ liệu phòng chat 1-1 không đúng định dạng.',
    });
  }

  return conversation;
}
/**
 * Thêm thành viên vào nhóm (`W3-BE-07`: `POST /api/v1/conversations/{id}/members`).
 * Trả về thông tin nhóm mới nhất kèm danh sách `members`.
 */
export async function addGroupMembers(
  conversationId: string,
  memberIds: string[],
  bearerToken: string,
): Promise<ApiConversationItem> {
  const response = await apiRequest<unknown>(
    `/conversations/${encodeURIComponent(conversationId)}/members`,
    {
      method: 'POST',
      bearerToken,
      body: { userIds: memberIds },
    },
  );

  const updated = parseConversationItem(response.data);
  if (!updated) {
    throw new AppApiError({
      kind: 'invalid_response',
      status: response.status,
      requestId: response.requestId,
      message: 'Dữ liệu nhóm sau khi thêm thành viên không đúng định dạng.',
    });
  }

  return updated;
}

/**
 * Rời khỏi phòng chat nhóm (`W3-BE-07`: `POST /api/v1/conversations/{id}/leave`).
 * Server trả về 204 No Content khi thành công.
 */
export async function leaveGroupConversation(
  conversationId: string,
  bearerToken: string,
): Promise<void> {
  await apiRequest<void>(
    `/conversations/${encodeURIComponent(conversationId)}/leave`,
    {
      method: 'POST',
      bearerToken,
    },
  );
}