import { API_PREFIX, getApiBaseUrl, REQUEST_TIMEOUT_MS } from './config';
import { AppApiError, isApiErrorCode } from './errors';

export interface ApiRequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  bearerToken?: string;
  headers?: Record<string, string>;
  timeoutMs?: number;
  /** Bỏ qua cơ chế tự refresh khi gặp 401 (dùng cho các API xác thực). */
  skipAuthRefresh?: boolean;
}

export interface ApiResponse<T> {
  data: T;
  status: number;
  requestId?: string;
}

export interface AuthInterceptor {
  getSessionGeneration?: () => number;
  refreshAccessToken: (failedAccessToken: string) => Promise<string | null>;
  onSessionInvalidated?: (
    error: AppApiError,
    expectedGeneration?: number,
  ) => Promise<void> | void;
}

let authInterceptor: AuthInterceptor | null = null;

/**
 * Đăng ký hook tự làm mới token và xử lý phiên hết hiệu lực dùng chung cho cả app
 * (tránh circular import giữa services/api và modules/auth).
 */
export function registerAuthInterceptor(interceptor: AuthInterceptor | null): void {
  authInterceptor = interceptor;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseRetryAfterSeconds(raw: string | null): number | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!/^[1-9][0-9]*$/.test(trimmed)) return undefined;
  const seconds = Number(trimmed);
  return Number.isSafeInteger(seconds) ? seconds : undefined;
}

function buildMobileHeaders(options: ApiRequestOptions): Record<string, string> {
  const headers: Record<string, string> = {};

  if (options.headers) {
    for (const [key, value] of Object.entries(options.headers)) {
      const lower = key.toLowerCase();
      // Kênh mobile tuyệt đối không gửi Origin hoặc Cookie phiên Web.
      if (lower === 'origin' || lower === 'cookie' || lower === 'x-auth-client') {
        continue;
      }
      headers[key] = value;
    }
  }

  headers.Accept = 'application/json';
  headers['X-Auth-Client'] = 'mobile';

  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  if (options.bearerToken) {
    headers.Authorization = `Bearer ${options.bearerToken}`;
  }

  return headers;
}

function safeParseJson(rawText: string): unknown | null {
  if (!rawText) return null;
  try {
    return JSON.parse(rawText) as unknown;
  } catch {
    return null;
  }
}

async function executeApiRequest<T>(
  normalizedPath: string,
  options: ApiRequestOptions,
): Promise<ApiResponse<T>> {
  const baseUrl = getApiBaseUrl();
  const url = `${baseUrl}${API_PREFIX}${normalizedPath}`;
  const timeoutMs = options.timeoutMs ?? REQUEST_TIMEOUT_MS;

  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  let response: Response;
  try {
    response = await fetch(url, {
      method: options.method ?? 'GET',
      headers: buildMobileHeaders(options),
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      // Ngăn gửi cookie jar (vd __Host-uth_refresh) trên kênh mobile.
      credentials: 'omit',
      signal: controller.signal,
    });
  } catch {
    if (timedOut) {
      throw new AppApiError({
        kind: 'timeout',
        message: 'Hết thời gian chờ phản hồi từ máy chủ.',
      });
    }
    throw new AppApiError({
      kind: 'network',
      message: 'Không thể kết nối máy chủ. Vui lòng kiểm tra mạng.',
    });
  } finally {
    clearTimeout(timer);
  }

  const requestIdHeader = response.headers.get('x-request-id') ?? undefined;
  const retryAfterSeconds = parseRetryAfterSeconds(response.headers.get('retry-after'));

  if (response.status === 204) {
    return {
      data: undefined as T,
      status: 204,
      requestId: requestIdHeader,
    };
  }

  let rawText = '';
  try {
    rawText = await response.text();
  } catch {
    throw new AppApiError({
      kind: 'network',
      status: response.status,
      requestId: requestIdHeader,
      message: 'Mất kết nối khi đang nhận dữ liệu từ máy chủ.',
    });
  }

  const parsed = safeParseJson(rawText);

  if (!response.ok) {
    if (isRecord(parsed) && isApiErrorCode(parsed.code) && typeof parsed.message === 'string') {
      const requestId = typeof parsed.requestId === 'string' ? parsed.requestId : requestIdHeader;
      const changeToken =
        parsed.code === 'PASSWORD_CHANGE_REQUIRED' && typeof parsed.changeToken === 'string'
          ? parsed.changeToken
          : undefined;
      const expiresIn =
        parsed.code === 'PASSWORD_CHANGE_REQUIRED' && typeof parsed.expiresIn === 'number'
          ? parsed.expiresIn
          : undefined;

      throw new AppApiError({
        kind: 'http',
        status: response.status,
        code: parsed.code,
        message: parsed.message,
        requestId,
        retryAfterSeconds,
        changeToken,
        expiresIn,
      });
    }

    // Lỗi proxy / gateway ngoài schema ApiError: không lộ raw HTML hoặc stack trace.
    throw new AppApiError({
      kind: 'http',
      status: response.status,
      requestId: requestIdHeader,
      retryAfterSeconds,
      message: 'Không thể xử lý yêu cầu lúc này. Vui lòng thử lại sau.',
    });
  }

  if (parsed === null) {
    throw new AppApiError({
      kind: 'invalid_response',
      status: response.status,
      requestId: requestIdHeader,
      message: 'Phản hồi từ máy chủ không đúng định dạng JSON.',
    });
  }

  return {
    data: parsed as T,
    status: response.status,
    requestId: requestIdHeader,
  };
}

export async function apiRequest<T>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<ApiResponse<T>> {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const pathWithoutQuery = normalizedPath.split('?')[0];
  const isAuthEndpoint =
    pathWithoutQuery === '/auth/login' ||
    pathWithoutQuery === '/auth/refresh' ||
    pathWithoutQuery === '/auth/logout';

  const requestGeneration =
    !isAuthEndpoint && !options.skipAuthRefresh && options.bearerToken
      ? authInterceptor?.getSessionGeneration?.()
      : undefined;

  try {
    return await executeApiRequest<T>(normalizedPath, options);
  } catch (err) {
    if (
      isAuthEndpoint ||
      options.skipAuthRefresh ||
      !options.bearerToken ||
      !authInterceptor ||
      !(err instanceof AppApiError) ||
      err.kind !== 'http'
    ) {
      throw err;
    }

    if (err.status === 401 && err.code === 'ACCESS_TOKEN_EXPIRED') {
      // Request cũ của phiên đã kết thúc (vd đã logout) thì không kích hoạt refresh.
      if (
        requestGeneration !== undefined &&
        authInterceptor.getSessionGeneration &&
        authInterceptor.getSessionGeneration() !== requestGeneration
      ) {
        throw err;
      }

      const newAccessToken = await authInterceptor.refreshAccessToken(options.bearerToken);
      if (!newAccessToken) {
        throw err;
      }

      try {
        return await executeApiRequest<T>(normalizedPath, {
          ...options,
          bearerToken: newAccessToken,
        });
      } catch (retryErr) {
        if (
          retryErr instanceof AppApiError &&
          (retryErr.code === 'SESSION_REVOKED' || retryErr.code === 'SESSION_UNAVAILABLE')
        ) {
          await authInterceptor.onSessionInvalidated?.(retryErr, requestGeneration);
        }
        throw retryErr;
      }
    }

    if (err.code === 'SESSION_REVOKED' || err.code === 'SESSION_UNAVAILABLE') {
      await authInterceptor.onSessionInvalidated?.(err, requestGeneration);
    }

    throw err;
  }
}