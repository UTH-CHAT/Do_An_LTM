export interface ApiErrorBody {
  code: string;
  message: string;
  requestId?: string;
}

export type ApiErrorKind = 'http' | 'network' | 'timeout' | 'invalid_response';

export interface ApiClientErrorInit {
  kind: ApiErrorKind;
  message: string;
  code: string;
  status?: number;
  requestId?: string;
  retryAfterSeconds?: number;
  cause?: unknown;
}

export class ApiClientError extends Error {
  readonly kind: ApiErrorKind;
  readonly code: string;
  readonly status?: number;
  readonly requestId?: string;
  readonly retryAfterSeconds?: number;

  constructor(init: ApiClientErrorInit) {
    super(init.message, init.cause !== undefined ? { cause: init.cause } : undefined);
    this.name = 'ApiClientError';
    this.kind = init.kind;
    this.code = init.code;
    this.status = init.status;
    this.requestId = init.requestId;
    this.retryAfterSeconds = init.retryAfterSeconds;
  }
}

export interface ApiRequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  timeoutMs?: number;
}

const DEFAULT_TIMEOUT_MS = 15_000;

function assertRelativePath(path: string): void {
  if (!path.startsWith('/') || path.startsWith('//')) {
    throw new TypeError(
      `Đường dẫn API phải là đường dẫn tương đối bắt đầu bằng "/" (ví dụ "/api/v1/..."), nhận được: "${path}".`,
    );
  }
}

function isApiErrorBody(value: unknown): value is ApiErrorBody {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const record = value as Record<string, unknown>;
  return (
    typeof record.code === 'string' &&
    record.code.length > 0 &&
    typeof record.message === 'string' &&
    record.message.length > 0 &&
    (record.requestId === undefined || typeof record.requestId === 'string')
  );
}

function parseRetryAfterSeconds(headerValue: string | null): number | undefined {
  if (!headerValue) {
    return undefined;
  }
  const trimmed = headerValue.trim();
  if (!/^\d+$/.test(trimmed)) {
    return undefined;
  }
  const seconds = Number(trimmed);
  return Number.isSafeInteger(seconds) && seconds >= 0 ? seconds : undefined;
}

function isRawBodyInit(body: unknown): body is BodyInit {
  return (
    typeof body === 'string' ||
    body instanceof Blob ||
    body instanceof FormData ||
    body instanceof URLSearchParams ||
    body instanceof ArrayBuffer
  );
}

function readJsonSafely(text: string): { ok: true; value: unknown } | { ok: false } {
  try {
    return { ok: true, value: JSON.parse(text) as unknown };
  } catch {
    return { ok: false };
  }
}

function buildFallbackHttpMessage(status: number): string {
  if (status === 401) {
    return 'Yêu cầu chưa được xác thực hoặc phiên truy cập không hợp lệ.';
  }
  if (status === 403) {
    return 'Bạn không có quyền thực hiện yêu cầu này.';
  }
  if (status === 429) {
    return 'Bạn thao tác quá nhanh. Vui lòng thử lại sau.';
  }
  if (status === 503) {
    return 'Dịch vụ tạm thời không khả dụng. Vui lòng thử lại sau.';
  }
  if (status >= 500) {
    return 'Hệ thống đang gặp sự cố. Vui lòng thử lại sau.';
  }
  return `Yêu cầu thất bại (HTTP ${status}).`;
}

/**
 * Gọi API cùng origin bằng đường dẫn tương đối (ví dụ `/api/v1/users/me`).
 * Khi chạy `npm run dev`, Vite proxy chuyển tiếp `/api` sang `BACKEND_URL` trong `web/.env`.
 */
export async function apiRequest<T = unknown>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<T> {
  assertRelativePath(path);

  const {
    body,
    headers: rawHeaders,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    signal: externalSignal,
    credentials = 'same-origin',
    ...rest
  } = options;

  const headers = new Headers(rawHeaders);
  if (!headers.has('Accept')) {
    headers.set('Accept', 'application/json');
  }

  let requestBody: BodyInit | undefined;
  if (body !== undefined) {
    if (isRawBodyInit(body)) {
      requestBody = body;
    } else {
      requestBody = JSON.stringify(body);
      if (!headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }
    }
  }

  const controller = new AbortController();
  let didTimeout = false;

  const onExternalAbort = (): void => {
    controller.abort(externalSignal?.reason);
  };

  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort(externalSignal.reason);
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  const timerId =
    timeoutMs > 0
      ? globalThis.setTimeout(() => {
          didTimeout = true;
          controller.abort();
        }, timeoutMs)
      : undefined;

  let response: Response;
  try {
    response = await fetch(path, {
      ...rest,
      headers,
      body: requestBody,
      credentials,
      signal: controller.signal,
    });
  } catch (error) {
    if (didTimeout) {
      throw new ApiClientError({
        kind: 'timeout',
        code: 'REQUEST_TIMEOUT',
        message: 'Hết thời gian chờ phản hồi từ máy chủ. Vui lòng thử lại.',
        cause: error,
      });
    }
    throw new ApiClientError({
      kind: 'network',
      code: 'NETWORK_ERROR',
      message: 'Không thể kết nối đến máy chủ. Vui lòng kiểm tra mạng và thử lại.',
      cause: error,
    });
  } finally {
    if (timerId !== undefined) {
      globalThis.clearTimeout(timerId);
    }
    externalSignal?.removeEventListener('abort', onExternalAbort);
  }

  const headerRequestId = response.headers.get('X-Request-Id') ?? undefined;
  const retryAfterSeconds = parseRetryAfterSeconds(response.headers.get('Retry-After'));

  if (!response.ok) {
    const text = await response.text().catch(() => '');
    const parsed = text.trim() ? readJsonSafely(text) : { ok: false as const };

    if (parsed.ok && isApiErrorBody(parsed.value)) {
      throw new ApiClientError({
        kind: 'http',
        code: parsed.value.code,
        message: parsed.value.message,
        status: response.status,
        requestId: parsed.value.requestId ?? headerRequestId,
        retryAfterSeconds,
      });
    }

    throw new ApiClientError({
      kind: 'http',
      code: 'HTTP_ERROR',
      message: buildFallbackHttpMessage(response.status),
      status: response.status,
      requestId: headerRequestId,
      retryAfterSeconds,
    });
  }

  if (response.status === 204 || response.status === 205) {
    return undefined as T;
  }

  const text = await response.text();
  if (!text.trim()) {
    return undefined as T;
  }

  const parsed = readJsonSafely(text);
  if (!parsed.ok) {
    throw new ApiClientError({
      kind: 'invalid_response',
      code: 'INVALID_RESPONSE',
      message: 'Phản hồi từ máy chủ không đúng định dạng JSON.',
      status: response.status,
      requestId: headerRequestId,
    });
  }

  return parsed.value as T;
}
