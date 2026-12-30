import { apiRequest, registerAuthInterceptor } from '../../services/api/client';
import { AppApiError } from '../../services/api/errors';
import {
  clearAllTokens,
  getAccessToken,
  getRefreshToken,
  getSessionGeneration,
  persistRefreshSession,
  readPersistedRefreshSession,
  saveLoginSession,
  saveRefreshedSession,
} from './tokenStorage';
import {
  USER_ROLES,
  type AuthSession,
  type CurrentUser,
  type LoginRequest,
  type MobileLoginResponse,
  type MobileRefreshResponse,
  type UserRole,
} from './types';

const VALID_ROLE_SET: ReadonlySet<string> = new Set(USER_ROLES);
const TERMINAL_REFRESH_ERROR_CODES: ReadonlySet<string> = new Set([
  'REFRESH_TOKEN_INVALID',
  'SESSION_REVOKED',
  'SESSION_UNAVAILABLE',
]);

type SessionInvalidatedListener = (error: AppApiError) => void;
const sessionInvalidatedListeners = new Set<SessionInvalidatedListener>();

let inFlightRefresh: {
  generation: number;
  promise: Promise<string | null>;
} | null = null;

export function subscribeSessionInvalidated(
  listener: SessionInvalidatedListener,
): () => void {
  sessionInvalidatedListeners.add(listener);
  return () => {
    sessionInvalidatedListeners.delete(listener);
  };
}

function notifySessionInvalidated(error: AppApiError): void {
  for (const listener of sessionInvalidatedListeners) {
    listener(error);
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyStringWithin(value: unknown, maxLength: number): value is string {
  return typeof value === 'string' && value.length >= 1 && value.length <= maxLength;
}

function isValidRole(value: unknown): value is UserRole {
  return typeof value === 'string' && VALID_ROLE_SET.has(value);
}

function isValidUtcIso(value: unknown): value is string {
  return typeof value === 'string' && value.endsWith('Z') && Number.isFinite(Date.parse(value));
}

function isValidCurrentUser(value: unknown): value is CurrentUser {
  if (!isRecord(value)) return false;
  if (!isNonEmptyStringWithin(value.id, 64)) return false;
  if (!isNonEmptyStringWithin(value.identifier, 254)) return false;
  if (!isNonEmptyStringWithin(value.displayName, 200)) return false;
  if (!Array.isArray(value.roles) || value.roles.length === 0) return false;

  const seen = new Set<string>();
  for (const role of value.roles) {
    if (!isValidRole(role) || seen.has(role)) return false;
    seen.add(role);
  }

  return true;
}

function isValidMobileLoginResponse(value: unknown): value is MobileLoginResponse {
  if (!isRecord(value)) return false;
  if (!isNonEmptyStringWithin(value.accessToken, 4096)) return false;
  if (value.tokenType !== 'Bearer') return false;
  if (
    typeof value.expiresIn !== 'number' ||
    !Number.isInteger(value.expiresIn) ||
    value.expiresIn < 1 ||
    value.expiresIn > 900
  ) {
    return false;
  }
  if (!isNonEmptyStringWithin(value.refreshToken, 4096)) return false;
  if (!isValidCurrentUser(value.user)) return false;
  if (!isValidUtcIso(value.sessionExpiresAt)) return false;
  if (value.sessionScope !== 'standard') return false;

  return true;
}

function isValidMobileRefreshResponse(value: unknown): value is MobileRefreshResponse {
  if (!isRecord(value)) return false;
  if (!isNonEmptyStringWithin(value.accessToken, 4096)) return false;
  if (value.tokenType !== 'Bearer') return false;
  if (
    typeof value.expiresIn !== 'number' ||
    !Number.isInteger(value.expiresIn) ||
    value.expiresIn < 1 ||
    value.expiresIn > 900
  ) {
    return false;
  }
  if (!isNonEmptyStringWithin(value.refreshToken, 4096)) return false;
  if (!isValidUtcIso(value.sessionExpiresAt)) return false;
  if (value.sessionScope !== 'standard') return false;

  return true;
}

async function performSingleRefresh(
  expectedGeneration: number,
  currentRefreshToken: string,
): Promise<string | null> {
  try {
    const response = await apiRequest<unknown>('/auth/refresh', {
      method: 'POST',
      bearerToken: currentRefreshToken,
      skipAuthRefresh: true,
    });

    if (!isValidMobileRefreshResponse(response.data)) {
      throw new AppApiError({
        kind: 'invalid_response',
        status: response.status,
        requestId: response.requestId,
        message: 'Dữ liệu làm mới phiên từ máy chủ không khớp hợp đồng MobileRefreshResponse.',
      });
    }

    const saved = await saveRefreshedSession(
      response.data,
      expectedGeneration,
      currentRefreshToken,
    );
    if (!saved) {
      return null;
    }

    return response.data.accessToken;
  } catch (err) {
    if (
      err instanceof AppApiError &&
      err.code !== undefined &&
      TERMINAL_REFRESH_ERROR_CODES.has(err.code)
    ) {
      if (getSessionGeneration() === expectedGeneration) {
        await clearAllTokens();
        notifySessionInvalidated(err);
      }
      return null;
    }
    // Lỗi mạng / timeout / 5xx / RATE_LIMITED / MAINTENANCE / invalid_response:
    // giữ nguyên phiên hiện tại và ném lỗi ra ngoài.
    throw err;
  }
}

/**
 * Đổi cặp access/refresh token mới (POST /api/v1/auth/refresh).
 * Single-flight: nhiều request hết hạn cùng lúc chỉ gọi /auth/refresh đúng MỘT lần.
 * Nếu accessToken trong RAM đã được request khác đổi xong thì tái sử dụng ngay.
 */
export async function refreshAccessToken(failedAccessToken?: string): Promise<string | null> {
  const currentAccessToken = getAccessToken();
  if (
    failedAccessToken &&
    currentAccessToken &&
    currentAccessToken !== failedAccessToken
  ) {
    return currentAccessToken;
  }

  const currentGeneration = getSessionGeneration();
  if (inFlightRefresh && inFlightRefresh.generation === currentGeneration) {
    return inFlightRefresh.promise;
  }

  const currentRefreshToken = getRefreshToken();
  if (!currentRefreshToken) {
    return null;
  }

  const entry: { generation: number; promise: Promise<string | null> } = {
    generation: currentGeneration,
    promise: Promise.resolve(null),
  };
  entry.promise = performSingleRefresh(currentGeneration, currentRefreshToken).finally(() => {
    if (inFlightRefresh === entry) {
      inFlightRefresh = null;
    }
  });
  inFlightRefresh = entry;

  return entry.promise;
}

registerAuthInterceptor({
  getSessionGeneration,
  refreshAccessToken,
  onSessionInvalidated: async (error, expectedGeneration) => {
    if (expectedGeneration !== undefined && getSessionGeneration() !== expectedGeneration) {
      return;
    }
    await clearAllTokens();
    notifySessionInvalidated(error);
  },
});

export type LoginValidationResult =
  | { ok: true; value: { identifier: string; password: string } }
  | { ok: false; error: string };

/**
 * - identifier: trim hai đầu, giữ nguyên số 0 đầu MSSV, không cho phép email ('@').
 * - password: giữ nguyên tuyệt đối, KHÔNG trim khoảng trắng.
 */
export function validateAndNormalizeLoginInput(
  rawIdentifier: string,
  rawPassword: string,
): LoginValidationResult {
  const identifier = rawIdentifier.trim();

  if (identifier.length === 0) {
    return { ok: false, error: 'Vui lòng nhập MSSV hoặc tên đăng nhập.' };
  }
  if (identifier.length > 254) {
    return { ok: false, error: 'MSSV hoặc tên đăng nhập tối đa 254 ký tự.' };
  }
  if (identifier.includes('@')) {
    return { ok: false, error: 'Vui lòng nhập MSSV hoặc tên đăng nhập, không dùng email.' };
  }
  if (rawPassword.length === 0) {
    return { ok: false, error: 'Vui lòng nhập mật khẩu.' };
  }
  if (rawPassword.length > 256) {
    return { ok: false, error: 'Mật khẩu tối đa 256 ký tự.' };
  }

  return { ok: true, value: { identifier, password: rawPassword } };
}

/**
 * Theo hợp đồng API v0.4: tài khoản thuần quản trị (chỉ có ADMIN / SYSTEM_ADMIN)
 * được hướng sang Web Admin.
 */
export function isAdminOnlyAccount(user: CurrentUser): boolean {
  return user.roles.every((role) => role === 'ADMIN' || role === 'SYSTEM_ADMIN');
}

export async function login(input: LoginRequest): Promise<AuthSession> {
  const validation = validateAndNormalizeLoginInput(input.identifier, input.password);
  if (!validation.ok) {
    throw new AppApiError({
      kind: 'http',
      status: 400,
      code: 'INVALID_REQUEST',
      message: validation.error,
    });
  }

  // Đúng 3 trường theo LoginRequest (additionalProperties: false).
  const payload: LoginRequest = {
    identifier: validation.value.identifier,
    password: validation.value.password,
    rememberMe: Boolean(input.rememberMe),
  };

  const startGeneration = getSessionGeneration();
  const response = await apiRequest<unknown>('/auth/login', {
    method: 'POST',
    body: payload,
    skipAuthRefresh: true,
  });

  if (!isValidMobileLoginResponse(response.data)) {
    throw new AppApiError({
      kind: 'invalid_response',
      status: response.status,
      requestId: response.requestId,
      message: 'Dữ liệu đăng nhập từ máy chủ không khớp hợp đồng MobileLoginResponse.',
    });
  }

  const committed = await saveLoginSession(response.data, payload.rememberMe, startGeneration);
  if (!committed) {
    throw new AppApiError({
      kind: 'invalid_response',
      status: response.status,
      requestId: response.requestId,
      message: 'Phiên đăng nhập đã bị hủy. Vui lòng thử lại.',
    });
  }

  return {
    ...response.data,
    rememberMe: payload.rememberMe,
  };
}

/**
 * Khôi phục phiên đăng nhập khi mở lại app (W3-AND-05).
 * - Nếu đã chọn "Ghi nhớ đăng nhập" (`rememberMe = true`), đọc `refreshToken` từ `SecureStore`,
 *   gọi `POST /api/v1/auth/refresh` và `GET /api/v1/users/me` để vào thẳng hội thoại.
 * - Nếu không có phiên lưu trong `SecureStore` (`rememberMe = false` hoặc hết hạn/hỏng),
 *   trả `null` để điều hướng về màn hình đăng nhập.
 */
export async function restoreSession(): Promise<AuthSession | null> {
  const startGeneration = getSessionGeneration();
  const persisted = await readPersistedRefreshSession();
  if (!persisted || getSessionGeneration() !== startGeneration) {
    return null;
  }

  try {
    const refreshResponse = await apiRequest<unknown>('/auth/refresh', {
      method: 'POST',
      bearerToken: persisted.refreshToken,
      skipAuthRefresh: true,
    });

    if (!isValidMobileRefreshResponse(refreshResponse.data)) {
      return null;
    }

    if (getSessionGeneration() !== startGeneration) {
      return null;
    }

    // Lưu ngay refreshToken mới đã được backend xoay vào SecureStore trước khi gọi /users/me,
    // tránh mất phiên nếu /users/me lỗi mạng/timeout/5xx hoặc user đóng app giữa chừng.
    const persistedRotated = await persistRefreshSession(refreshResponse.data, startGeneration);
    if (!persistedRotated) {
      return null;
    }

    const meResponse = await apiRequest<unknown>('/users/me', {
      method: 'GET',
      bearerToken: refreshResponse.data.accessToken,
      skipAuthRefresh: true,
    });

    if (!isValidCurrentUser(meResponse.data)) {
      return null;
    }

    const loginLike: MobileLoginResponse = {
      ...refreshResponse.data,
      user: meResponse.data,
    };

    const committed = await saveLoginSession(loginLike, true, startGeneration);
    if (!committed) {
      return null;
    }

    return {
      ...loginLike,
      rememberMe: true,
    };
  } catch (err) {
    if (
      err instanceof AppApiError &&
      err.code !== undefined &&
      TERMINAL_REFRESH_ERROR_CODES.has(err.code)
    ) {
      if (getSessionGeneration() === startGeneration) {
        await clearAllTokens();
      }
      return null;
    }
    // Lỗi mạng/timeout/5xx: giữ nguyên refreshToken trong SecureStore cho lần mở lại sau.
    return null;
  }
}

/**
 * Gọi GET /api/v1/users/me bằng accessToken trong RAM;
 * tự động đổi token qua interceptor trong apiRequest nếu gặp ACCESS_TOKEN_EXPIRED.
 */
export async function getCurrentUser(): Promise<CurrentUser> {
  const startGeneration = getSessionGeneration();
  const token = getAccessToken();
  if (!token) {
    throw new AppApiError({
      kind: 'http',
      status: 401,
      code: 'AUTH_TOKEN_INVALID',
      message: 'Phiên truy cập không hợp lệ hoặc đã hết hạn.',
    });
  }

  try {
    const response = await apiRequest<unknown>('/users/me', {
      method: 'GET',
      bearerToken: token,
    });

    if (!isValidCurrentUser(response.data)) {
      throw new AppApiError({
        kind: 'invalid_response',
        status: response.status,
        requestId: response.requestId,
        message: 'Dữ liệu hồ sơ từ máy chủ không hợp lệ.',
      });
    }

    return response.data;
  } catch (err) {
    if (
      err instanceof AppApiError &&
      (err.code === 'SESSION_REVOKED' || err.code === 'SESSION_UNAVAILABLE') &&
      getSessionGeneration() === startGeneration
    ) {
      await clearAllTokens();
      notifySessionInvalidated(err);
    }
    throw err;
  }
}

/**
 * Đăng xuất tối giản theo contract (dùng chung cho W2-AND-04 hoặc dọn phiên admin-only).
 * Mất mạng sẽ chỉ trả serverRevoked = false, vẫn xóa sạch token trên thiết bị.
 */
export async function logout(): Promise<{ serverRevoked: boolean; secureStoreCleared: boolean }> {
  const currentRefreshToken = getRefreshToken();
  const { secureStoreCleared } = await clearAllTokens();

  if (!currentRefreshToken) {
    return { serverRevoked: false, secureStoreCleared };
  }

  try {
    const response = await apiRequest<void>('/auth/logout', {
      method: 'POST',
      bearerToken: currentRefreshToken,
      skipAuthRefresh: true,
    });
    return { serverRevoked: response.status === 204, secureStoreCleared };
  } catch {
    return { serverRevoked: false, secureStoreCleared };
  }
}

export function mapLoginErrorToMessage(error: unknown): string {
  if (!(error instanceof AppApiError)) {
    return 'Không thể đăng nhập lúc này. Vui lòng thử lại sau.';
  }

  if (error.kind === 'config') {
    return error.message;
  }
  if (error.kind === 'timeout' || error.kind === 'network') {
    return 'Không thể kết nối máy chủ. Vui lòng kiểm tra mạng và thử lại.';
  }
  if (error.kind === 'invalid_response') {
    const trace = error.requestId ? ` (Mã tra soát: ${error.requestId})` : '';
    return `Không thể xử lý phản hồi đăng nhập lúc này.${trace}`;
  }

  switch (error.code) {
    case 'INVALID_CREDENTIALS':
      // Sai mật khẩu, không tồn tại hoặc tài khoản bị khóa (E) dùng chung một thông báo.
      return 'Thông tin đăng nhập không hợp lệ.';
    case 'INVALID_REQUEST':
      return 'Dữ liệu yêu cầu không hợp lệ. Vui lòng kiểm tra lại.';
    case 'ORIGIN_NOT_ALLOWED':
      return 'Yêu cầu không đến từ nguồn được chấp nhận. Vui lòng kiểm tra cấu hình ứng dụng.';
    case 'ACCESS_DENIED':
      return 'Không có quyền thực hiện yêu cầu này.';
    case 'PASSWORD_CHANGE_REQUIRED':
      return 'Tài khoản cần đổi mật khẩu. Tính năng đổi mật khẩu bắt buộc chưa được mở ở phiên bản tuần 2, vui lòng liên hệ quản trị viên.';
    case 'UNSUPPORTED_MEDIA_TYPE':
      return 'Định dạng yêu cầu không hợp lệ (cần application/json).';
    case 'RATE_LIMITED':
      return 'Đã vượt giới hạn yêu cầu. Vui lòng thử lại sau.';
    case 'MAINTENANCE':
      return error.retryAfterSeconds
        ? `Hệ thống đang bảo trì. Vui lòng thử lại sau khoảng ${error.retryAfterSeconds} giây.`
        : 'Hệ thống đang bảo trì. Vui lòng thử lại sau.';
    case 'INTERNAL_ERROR':
    default: {
      const trace = error.requestId ? ` (Mã tra soát: ${error.requestId})` : '';
      return `Không thể xử lý yêu cầu lúc này. Vui lòng thử lại sau.${trace}`;
    }
  }
}