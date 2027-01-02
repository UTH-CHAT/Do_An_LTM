import { apiRequest } from '@/services/api/client';
import { AppApiError } from '@/services/api/errors';

/**
 * API client cho màn hình Danh sách bạn bè (`W4-AND-01`).
 * Bám sát đặc tả `W4-BE-01` (`docs/contracts/openapi.yaml` trên `origin/dev/backend`).
 */

export interface ApiFriendItem {
  userId: string;
  identifier: string;
  displayName: string;
  friendsSince: string;
}

export interface FriendsRequestOptions {
  bearerToken: string;
}

const DECIMAL_ID_PATTERN = /^[1-9][0-9]{0,63}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0;
}

function isDecimalId(value: unknown): value is string {
  return typeof value === 'string' && DECIMAL_ID_PATTERN.test(value);
}

function parseApiFriendItem(value: unknown): ApiFriendItem | null {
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

/**
 * Lấy danh sách bạn bè hiện tại (`GET /api/v1/friends`).
 */
export async function fetchFriends(
  options: FriendsRequestOptions,
  query?: string,
): Promise<ApiFriendItem[]> {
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

  const items: ApiFriendItem[] = [];
  for (const raw of response.data.items) {
    const parsed = parseApiFriendItem(raw);
    if (parsed) {
      items.push(parsed);
    }
  }
  return items;
}

/**
 * Lấy số lời mời kết bạn đang chờ phản hồi (`GET /api/v1/friends/requests?direction=incoming&status=PENDING`).
 * Trả `0` nếu không đọc được để không chặn hiển thị danh sách bạn bè chính.
 */
export async function fetchPendingIncomingRequestsCount(
  options: FriendsRequestOptions,
): Promise<number> {
  try {
    const response = await apiRequest<unknown>(
      '/friends/requests?direction=incoming&status=PENDING',
      {
        method: 'GET',
        bearerToken: options.bearerToken,
      },
    );

    if (!isRecord(response.data) || !Array.isArray(response.data.items)) {
      return 0;
    }

    return response.data.items.length;
  } catch {
    return 0;
  }
}

/**
 * Hủy kết bạn (`DELETE /api/v1/friends/{friendUserId}`).
 */
export async function removeFriend(
  friendUserId: string,
  options: FriendsRequestOptions,
): Promise<void> {
  const target = friendUserId.trim();
  if (!isDecimalId(target)) {
    throw new AppApiError({
      kind: 'http',
      status: 400,
      message: 'Mã người dùng không hợp lệ.',
    });
  }

  await apiRequest<void>(`/friends/${encodeURIComponent(target)}`, {
    method: 'DELETE',
    bearerToken: options.bearerToken,
  });
}
