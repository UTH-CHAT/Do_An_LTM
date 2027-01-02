import { apiRequest } from '@/services/api/client';
import { AppApiError } from '@/services/api/errors';

export type FriendshipRelationshipStatus =
  | 'NONE'
  | 'PENDING_OUTGOING'
  | 'PENDING_INCOMING'
  | 'FRIENDS';

export type FriendRequestStatus =
  | 'PENDING'
  | 'ACCEPTED'
  | 'REJECTED'
  | 'CANCELLED';

export interface FriendUserSummary {
  id: string;
  identifier: string;
  displayName: string;
}

export interface FriendItem {
  userId: string;
  identifier: string;
  displayName: string;
  friendsSince: string;
}

export interface FriendRequestItem {
  id: string;
  sender: FriendUserSummary;
  receiver: FriendUserSummary;
  status: FriendRequestStatus;
  createdAt: string;
  updatedAt: string;
}

export interface FriendshipStatusResponse {
  userId: string;
  status: FriendshipRelationshipStatus;
  requestId: string | null;
}

export interface FriendsRequestOptions {
  bearerToken: string;
}

const DECIMAL_ID_PATTERN = /^[1-9][0-9]{0,63}$/;
const RELATIONSHIP_STATUS_SET: ReadonlySet<string> = new Set([
  'NONE',
  'PENDING_OUTGOING',
  'PENDING_INCOMING',
  'FRIENDS',
]);
const REQUEST_STATUS_SET: ReadonlySet<string> = new Set([
  'PENDING',
  'ACCEPTED',
  'REJECTED',
  'CANCELLED',
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0;
}

function isDecimalId(value: unknown): value is string {
  return typeof value === 'string' && DECIMAL_ID_PATTERN.test(value);
}

function parseFriendUserSummary(value: unknown): FriendUserSummary | null {
  if (!isRecord(value)) return null;
  if (
    !isDecimalId(value.id) ||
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

function parseFriendItem(value: unknown): FriendItem | null {
  if (!isRecord(value)) return null;
  if (
    !isDecimalId(value.userId) ||
    !isNonEmptyString(value.identifier) ||
    typeof value.displayName !== 'string' ||
    !isNonEmptyString(value.friendsSince)
  ) {
    return null;
  }
  return {
    userId: value.userId,
    identifier: value.identifier,
    displayName: value.displayName,
    friendsSince: value.friendsSince,
  };
}

function parseFriendRequestItem(value: unknown): FriendRequestItem | null {
  if (!isRecord(value)) return null;
  const sender = parseFriendUserSummary(value.sender);
  const receiver = parseFriendUserSummary(value.receiver);
  if (
    !isDecimalId(value.id) ||
    !sender ||
    !receiver ||
    typeof value.status !== 'string' ||
    !REQUEST_STATUS_SET.has(value.status) ||
    !isNonEmptyString(value.createdAt) ||
    !isNonEmptyString(value.updatedAt)
  ) {
    return null;
  }
  return {
    id: value.id,
    sender,
    receiver,
    status: value.status as FriendRequestStatus,
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
  };
}

function parseFriendshipStatus(value: unknown): FriendshipStatusResponse | null {
  if (!isRecord(value)) return null;
  if (
    !isDecimalId(value.userId) ||
    typeof value.status !== 'string' ||
    !RELATIONSHIP_STATUS_SET.has(value.status)
  ) {
    return null;
  }
  const requestId =
    typeof value.requestId === 'string' && isDecimalId(value.requestId)
      ? value.requestId
      : null;

  return {
    userId: value.userId,
    status: value.status as FriendshipRelationshipStatus,
    requestId,
  };
}

/**
 * Lấy ID tài khoản hiện tại từ `GET /api/v1/users/me` để nhận diện chính mình khi tìm kiếm.
 * Trả `null` nếu không đọc được để luồng tìm kiếm không bị chặn.
 */
export async function fetchCurrentUserId(
  options: FriendsRequestOptions,
): Promise<string | null> {
  try {
    const response = await apiRequest<unknown>('/users/me', {
      method: 'GET',
      bearerToken: options.bearerToken,
    });
    if (isRecord(response.data) && isDecimalId(response.data.id)) {
      return response.data.id;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Lấy danh sách bạn bè hiện tại (`GET /api/v1/friends`).
 */
export async function fetchFriends(
  options: FriendsRequestOptions,
  query?: string,
): Promise<FriendItem[]> {
  const trimmed = query?.trim() ?? '';
  const path = trimmed
    ? `/friends?q=${encodeURIComponent(trimmed)}`
    : '/friends';

  const response = await apiRequest<unknown>(path, {
    method: 'GET',
    bearerToken: options.bearerToken,
  });

  if (!isRecord(response.data) || !Array.isArray(response.data.items)) {
    throw new AppApiError({
      kind: 'invalid_response',
      message: 'Phản hồi danh sách bạn bè không đúng định dạng.',
    });
  }

  const items: FriendItem[] = [];
  for (const raw of response.data.items) {
    const parsed = parseFriendItem(raw);
    if (parsed) {
      items.push(parsed);
    }
  }
  return items;
}

/**
 * Lấy trạng thái quan hệ giữa tài khoản hiện tại và `targetUserId`
 * (`GET /api/v1/friends/status/{targetUserId}`).
 */
export async function fetchFriendshipStatus(
  targetUserId: string,
  options: FriendsRequestOptions,
): Promise<FriendshipStatusResponse> {
  const target = targetUserId.trim();
  if (!isDecimalId(target)) {
    throw new AppApiError({
      kind: 'http',
      status: 400,
      message: 'Mã người dùng không hợp lệ.',
    });
  }

  const response = await apiRequest<unknown>(
    `/friends/status/${encodeURIComponent(target)}`,
    {
      method: 'GET',
      bearerToken: options.bearerToken,
    },
  );

  const parsed = parseFriendshipStatus(response.data);
  if (!parsed) {
    throw new AppApiError({
      kind: 'invalid_response',
      message: 'Phản hồi trạng thái kết bạn không đúng định dạng.',
    });
  }
  return parsed;
}

/**
 * Gửi lời mời kết bạn (`POST /api/v1/friends/requests`).
 * Backend kiểm chặt schema: body chỉ được chứa duy nhất trường `targetUserId` dạng chuỗi thập phân.
 */
export async function sendFriendRequest(
  targetUserId: string,
  options: FriendsRequestOptions,
): Promise<FriendRequestItem> {
  const target = targetUserId.trim();
  if (!isDecimalId(target)) {
    throw new AppApiError({
      kind: 'http',
      status: 400,
      message: 'Mã người dùng không hợp lệ.',
    });
  }

  const response = await apiRequest<unknown>('/friends/requests', {
    method: 'POST',
    bearerToken: options.bearerToken,
    body: { targetUserId: target },
  });

  const parsed = parseFriendRequestItem(response.data);
  if (!parsed) {
    throw new AppApiError({
      kind: 'invalid_response',
      message: 'Phản hồi lời mời kết bạn không đúng định dạng.',
    });
  }
  return parsed;
}