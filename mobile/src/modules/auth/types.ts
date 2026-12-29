export const USER_ROLES = ['STUDENT', 'LECTURER', 'STAFF', 'ADMIN', 'SYSTEM_ADMIN'] as const;

export type UserRole = (typeof USER_ROLES)[number];

export type SessionScope = 'standard';

export interface LoginRequest {
  identifier: string;
  password: string;
  rememberMe: boolean;
}

export interface CurrentUser {
  /** Định danh opaque dạng chuỗi; tuyệt đối không ép sang number. */
  id: string;
  /** Username đã cấp (MSSV giữ nguyên số 0 đầu hoặc username Admin). */
  identifier: string;
  displayName: string;
  roles: UserRole[];
}

export interface MobileLoginResponse {
  accessToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
  refreshToken: string;
  user: CurrentUser;
  /** ISO-8601 UTC kết thúc bằng 'Z', không đổi khi refresh. */
  sessionExpiresAt: string;
  sessionScope: SessionScope;
}

export interface MobileRefreshResponse {
  accessToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
  refreshToken: string;
  /** ISO-8601 UTC kết thúc bằng 'Z', không đổi khi refresh. */
  sessionExpiresAt: string;
  sessionScope: SessionScope;
}

export interface AuthSession extends MobileLoginResponse {
  rememberMe: boolean;
}

export interface PersistedRefreshSession {
  refreshToken: string;
  sessionExpiresAt: string;
  sessionScope: SessionScope;
}