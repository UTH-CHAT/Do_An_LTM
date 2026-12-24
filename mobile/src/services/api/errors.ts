/**
 * Khớp 23/23 mã lỗi trong ApiError.code (docs/contracts/openapi.yaml)
 * và backend/.../common/error/ErrorCode.java.
 */
export const API_ERROR_CODES = [
  'INVALID_REQUEST',
  'INVALID_CREDENTIALS',
  'AUTH_TOKEN_INVALID',
  'REFRESH_TOKEN_INVALID',
  'SESSION_UNAVAILABLE',
  'PASSWORD_CHANGE_REQUIRED',
  'ORIGIN_NOT_ALLOWED',
  'RATE_LIMITED',
  'UNSUPPORTED_MEDIA_TYPE',
  'MAINTENANCE',
  'INTERNAL_ERROR',
  'RECOVERY_OTP_INVALID',
  'RESET_TOKEN_INVALID',
  'PASSWORD_POLICY_VIOLATION',
  'PASSWORD_CONFIRMATION_MISMATCH',
  'CURRENT_PASSWORD_INVALID',
  'RECOVERY_UNAVAILABLE',
  'ACCESS_TOKEN_EXPIRED',
  'SESSION_REVOKED',
  'ACCESS_DENIED',
  'PASSWORD_CHANGE_TOKEN_INVALID',
  'MAINTENANCE_VERSION_CONFLICT',
  'CURSOR_RESET_REQUIRED',
] as const;

export type ApiErrorCode = (typeof API_ERROR_CODES)[number];

const API_ERROR_CODE_SET: ReadonlySet<string> = new Set(API_ERROR_CODES);

export function isApiErrorCode(value: unknown): value is ApiErrorCode {
  return typeof value === 'string' && API_ERROR_CODE_SET.has(value);
}

export type AppErrorKind = 'http' | 'network' | 'timeout' | 'invalid_response' | 'config';

export interface AppApiErrorInit {
  kind: AppErrorKind;
  message: string;
  status?: number;
  code?: ApiErrorCode;
  requestId?: string;
  retryAfterSeconds?: number;
  /** Chỉ giữ trong bộ nhớ khi code === PASSWORD_CHANGE_REQUIRED; không log. */
  changeToken?: string;
  expiresIn?: number;
}

export class AppApiError extends Error {
  readonly kind: AppErrorKind;
  readonly status?: number;
  readonly code?: ApiErrorCode;
  readonly requestId?: string;
  readonly retryAfterSeconds?: number;
  readonly changeToken?: string;
  readonly expiresIn?: number;

  constructor(init: AppApiErrorInit) {
    super(init.message);
    this.name = 'AppApiError';
    this.kind = init.kind;
    this.status = init.status;
    this.code = init.code;
    this.requestId = init.requestId;
    this.retryAfterSeconds = init.retryAfterSeconds;
    this.changeToken = init.changeToken;
    this.expiresIn = init.expiresIn;
  }
}