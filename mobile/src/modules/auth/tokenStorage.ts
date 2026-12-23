import * as SecureStore from 'expo-secure-store';

import type { CurrentUser, MobileLoginResponse, PersistedRefreshSession } from './types';

export const REFRESH_SESSION_SECURE_STORE_KEY = 'uth_chat.refresh_session.v1';

// Bộ nhớ tiến trình (RAM): accessToken LUÔN chỉ lưu ở đây.
let sessionGeneration = 0;
let accessToken: string | null = null;
let refreshToken: string | null = null;
let sessionExpiresAt: string | null = null;
let sessionScope: 'standard' | null = null;
let currentUser: CurrentUser | null = null;
let remembered = false;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isExpiredIsoUtc(iso: string): boolean {
  const timestamp = Date.parse(iso);
  return !Number.isFinite(timestamp) || timestamp <= Date.now();
}

export function getSessionGeneration(): number {
  return sessionGeneration;
}

/**
 * Lưu phiên sau khi đăng nhập:
 * - accessToken: chỉ giữ trong bộ nhớ.
 * - refreshToken:
 *   + rememberMe = false -> chỉ giữ trong bộ nhớ (đồng thời xóa bản cũ trong SecureStore nếu có).
 *   + rememberMe = true  -> ghi vào SecureStore trước khi công bố ra bộ nhớ.
 * Dùng generation fence để chặn phản hồi đến muộn khôi phục phiên sau logout.
 */
export async function saveLoginSession(
  response: MobileLoginResponse,
  rememberMe: boolean,
  expectedGeneration: number,
): Promise<boolean> {
  if (expectedGeneration !== sessionGeneration) {
    return false;
  }

  if (rememberMe) {
    const persisted: PersistedRefreshSession = {
      refreshToken: response.refreshToken,
      sessionExpiresAt: response.sessionExpiresAt,
      sessionScope: response.sessionScope,
    };
    await SecureStore.setItemAsync(REFRESH_SESSION_SECURE_STORE_KEY, JSON.stringify(persisted));

    if (expectedGeneration !== sessionGeneration) {
      try {
        await SecureStore.deleteItemAsync(REFRESH_SESSION_SECURE_STORE_KEY);
      } catch {
        // Bỏ qua lỗi xóa dọn dẹp; bộ nhớ vẫn không được cập nhật.
      }
      return false;
    }
  } else {
    // Đảm bảo không còn refreshToken cũ lưu trên SecureStore khi người dùng chọn không ghi nhớ.
    await SecureStore.deleteItemAsync(REFRESH_SESSION_SECURE_STORE_KEY);

    if (expectedGeneration !== sessionGeneration) {
      return false;
    }
  }

  accessToken = response.accessToken;
  refreshToken = response.refreshToken;
  sessionExpiresAt = response.sessionExpiresAt;
  sessionScope = response.sessionScope;
  currentUser = response.user;
  remembered = rememberMe;

  return true;
}

export function getAccessToken(): string | null {
  return accessToken;
}

export function getRefreshToken(): string | null {
  return refreshToken;
}

export function getCurrentUserSnapshot(): CurrentUser | null {
  return currentUser;
}

export function getSessionMetadata(): {
  sessionExpiresAt: string;
  sessionScope: 'standard';
  rememberMe: boolean;
} | null {
  if (!sessionExpiresAt || !sessionScope) {
    return null;
  }
  return { sessionExpiresAt, sessionScope, rememberMe: remembered };
}

/**
 * Đọc refreshToken đã lưu bền vững (phục vụ kiểm thử V04-08 hoặc refresh ở task sau).
 * Tự động xóa và trả null nếu dữ liệu hỏng hoặc đã quá sessionExpiresAt.
 */
export async function readPersistedRefreshSession(): Promise<PersistedRefreshSession | null> {
  const raw = await SecureStore.getItemAsync(REFRESH_SESSION_SECURE_STORE_KEY);
  if (!raw) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw) as unknown;
  } catch {
    await SecureStore.deleteItemAsync(REFRESH_SESSION_SECURE_STORE_KEY);
    return null;
  }

  if (
    !isRecord(parsed) ||
    typeof parsed.refreshToken !== 'string' ||
    parsed.refreshToken.length === 0 ||
    parsed.refreshToken.length > 4096 ||
    typeof parsed.sessionExpiresAt !== 'string' ||
    !parsed.sessionExpiresAt.endsWith('Z') ||
    parsed.sessionScope !== 'standard' ||
    isExpiredIsoUtc(parsed.sessionExpiresAt)
  ) {
    await SecureStore.deleteItemAsync(REFRESH_SESSION_SECURE_STORE_KEY);
    return null;
  }

  return {
    refreshToken: parsed.refreshToken,
    sessionExpiresAt: parsed.sessionExpiresAt,
    sessionScope: 'standard',
  };
}

/**
 * Xóa toàn bộ token trong RAM và SecureStore (dùng lại trực tiếp cho W2-AND-04).
 */
export async function clearAllTokens(): Promise<{ secureStoreCleared: boolean }> {
  sessionGeneration += 1;
  accessToken = null;
  refreshToken = null;
  sessionExpiresAt = null;
  sessionScope = null;
  currentUser = null;
  remembered = false;

  try {
    await SecureStore.deleteItemAsync(REFRESH_SESSION_SECURE_STORE_KEY);
    return { secureStoreCleared: true };
  } catch {
    return { secureStoreCleared: false };
  }
}