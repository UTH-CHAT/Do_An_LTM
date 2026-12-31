import { API_PREFIX, getApiBaseUrl } from '@/services/api/config';
import { AppApiError, isApiErrorCode } from '@/services/api/errors';

/**
 * Module upload/download tệp đính kèm dùng chung cho `W3-IOS-12` (ảnh) và `W3-IOS-13` (tài liệu).
 * Bám sát hợp đồng `W3-BE-08` trên `dev/backend`:
 * - `POST /api/v1/conversations/{conversationId}/attachments` (`multipart/form-data`, trường `file`)
 * - `GET  /api/v1/attachments/{attachmentId}/download`
 */

export const MAX_IMAGE_BYTES = 20 * 1024 * 1024;
export const MAX_DOCUMENT_BYTES = 50 * 1024 * 1024;
export const UPLOAD_TIMEOUT_MS = 60_000;
export const IMAGE_DOWNLOAD_TIMEOUT_MS = 30_000;
const MAX_CACHED_IMAGES = 30;

export const ALLOWED_IMAGE_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp', 'gif'] as const;
export const ALLOWED_DOCUMENT_EXTENSIONS = ['pdf', 'docx', 'xlsx'] as const;

export interface UploadFileCandidate {
  uri: string;
  fileName: string;
  mimeType: string;
  size?: number;
}

export interface NormalizedUploadFile {
  uri: string;
  fileName: string;
  mimeType: string;
  size: number;
  kind: 'image' | 'document';
}

export interface UploadProgressEvent {
  loaded: number;
  total: number;
  percent: number;
}

export interface UploadedAttachmentMetadata {
  id: string;
  fileName: string;
  contentType: string;
  size: number;
}

export interface UploadAttachmentOptions {
  getAccessToken: () => string | null;
  refreshAccessToken?: (failedAccessToken: string) => Promise<string | null>;
  expectedKind?: 'image' | 'document';
  onProgress?: (progress: UploadProgressEvent) => void;
  signal?: AbortSignal;
  timeoutMs?: number;
}

export interface FetchAuthenticatedImageOptions {
  getAccessToken: () => string | null;
  refreshAccessToken?: (failedAccessToken: string) => Promise<string | null>;
  fallbackContentType?: string;
  timeoutMs?: number;
}

const IMAGE_EXT_TO_MIME: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
};

const DOC_EXT_TO_MIME: Record<string, string> = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};

const IMAGE_MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

const DOC_MIME_TO_EXT: Record<string, string> = {
  'application/pdf': 'pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
};

const ATTACHMENT_ID_PATTERN = /^[1-9][0-9]{0,63}$/;
const CANCELLED_MESSAGE = 'Đã hủy tải tệp lên.';
const BASE64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

const imageUriCache = new Map<string, string>();
const inFlightImageFetches = new Map<string, Promise<string>>();

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function stripFilename(raw: string): string {
  const normalized = raw.replace(/\\/g, '/').trim();
  const segments = normalized.split('/');
  return segments[segments.length - 1] ?? '';
}

function getExtension(fileName: string): string {
  const dotIdx = fileName.lastIndexOf('.');
  if (dotIdx <= 0 || dotIdx === fileName.length - 1) return '';
  return fileName.slice(dotIdx + 1).toLowerCase();
}

function normalizeMimeType(raw: string): string {
  const base = raw.split(';')[0]?.trim().toLowerCase() ?? '';
  return base === 'image/jpg' ? 'image/jpeg' : base;
}

export function isUploadCancelledError(error: unknown): boolean {
  return error instanceof AppApiError && error.kind === 'network' && error.message === CANCELLED_MESSAGE;
}

/**
 * Kiểm tra & chuẩn hóa thông tin tệp trước khi gửi lên `POST /api/v1/conversations/{id}/attachments`.
 * Khớp chặt với quy tắc trong `AttachmentValidationService.java` (`W3-BE-08`).
 */
export function normalizeAttachmentCandidate(
  candidate: UploadFileCandidate,
  expectedKind?: 'image' | 'document',
): NormalizedUploadFile {
  if (!candidate.uri || !candidate.uri.trim()) {
    throw new AppApiError({
      kind: 'invalid_response',
      message: 'Không tìm thấy đường dẫn tệp để tải lên.',
    });
  }

  if (candidate.size !== undefined && (!Number.isFinite(candidate.size) || candidate.size <= 0)) {
    throw new AppApiError({
      kind: 'http',
      status: 400,
      code: 'INVALID_REQUEST',
      message: 'Tệp tải lên rỗng hoặc không hợp lệ.',
    });
  }

  const normalizedMime = normalizeMimeType(candidate.mimeType ?? '');
  let fileName = stripFilename(candidate.fileName ?? '');
  let ext = getExtension(fileName);

  if (!ext) {
    const inferredExt = IMAGE_MIME_TO_EXT[normalizedMime] ?? DOC_MIME_TO_EXT[normalizedMime] ?? '';
    if (inferredExt) {
      const baseName = fileName || (IMAGE_EXT_TO_MIME[inferredExt] ? `photo-${Date.now()}` : `file-${Date.now()}`);
      fileName = `${baseName}.${inferredExt}`;
      ext = inferredExt;
    }
  }

  const isImageExt = ext in IMAGE_EXT_TO_MIME;
  const isDocExt = ext in DOC_EXT_TO_MIME;

  if (expectedKind === 'image' && !isImageExt) {
    throw new AppApiError({
      kind: 'http',
      status: 415,
      code: 'UNSUPPORTED_MEDIA_TYPE',
      message: 'Chỉ hỗ trợ ảnh định dạng JPG, JPEG, PNG, WEBP hoặc GIF.',
    });
  }

  if (expectedKind === 'document' && !isDocExt) {
    throw new AppApiError({
      kind: 'http',
      status: 415,
      code: 'UNSUPPORTED_MEDIA_TYPE',
      message: 'Chỉ hỗ trợ tài liệu định dạng PDF, DOCX hoặc XLSX.',
    });
  }

  if (!isImageExt && !isDocExt) {
    throw new AppApiError({
      kind: 'http',
      status: 415,
      code: 'UNSUPPORTED_MEDIA_TYPE',
      message: 'Chỉ hỗ trợ ảnh (JPG, JPEG, PNG, WEBP, GIF) và tài liệu (PDF, DOCX, XLSX).',
    });
  }

  const kind: 'image' | 'document' = isImageExt ? 'image' : 'document';
  const expectedMime = kind === 'image' ? IMAGE_EXT_TO_MIME[ext] : DOC_EXT_TO_MIME[ext];
  const resolvedMime =
    normalizedMime && normalizedMime !== 'application/octet-stream' ? normalizedMime : expectedMime;

  if (kind === 'image' && resolvedMime !== expectedMime) {
    throw new AppApiError({
      kind: 'http',
      status: 415,
      code: 'UNSUPPORTED_MEDIA_TYPE',
      message: 'Chỉ hỗ trợ ảnh định dạng JPG, JPEG, PNG, WEBP hoặc GIF.',
    });
  }

  const maxBytes = kind === 'image' ? MAX_IMAGE_BYTES : MAX_DOCUMENT_BYTES;
  if (candidate.size !== undefined && candidate.size > maxBytes) {
    throw new AppApiError({
      kind: 'http',
      status: 413,
      code: 'INVALID_REQUEST',
      message:
        kind === 'image'
          ? 'Ảnh vượt quá dung lượng tối đa 20 MB.'
          : 'Tệp vượt quá dung lượng tối đa 50 MB.',
    });
  }

  return {
    uri: candidate.uri,
    fileName,
    mimeType: expectedMime,
    size: candidate.size !== undefined ? Math.floor(candidate.size) : 0,
    kind,
  };
}

export function parseAttachmentMetadataResponse(raw: unknown): UploadedAttachmentMetadata | null {
  if (!isRecord(raw)) return null;

  let id = '';
  if (typeof raw.id === 'string' && ATTACHMENT_ID_PATTERN.test(raw.id)) {
    id = raw.id;
  } else if (typeof raw.id === 'number' && Number.isSafeInteger(raw.id) && raw.id > 0) {
    id = String(raw.id);
  }
  if (!id) return null;

  const fileNameRaw =
    typeof raw.fileName === 'string' && raw.fileName.trim()
      ? raw.fileName.trim()
      : typeof raw.originalFilename === 'string' && raw.originalFilename.trim()
        ? raw.originalFilename.trim()
        : '';
  const contentTypeRaw =
    typeof raw.contentType === 'string' && raw.contentType.trim() ? raw.contentType.trim() : '';
  const sizeRaw =
    typeof raw.size === 'number'
      ? raw.size
      : typeof raw.sizeBytes === 'number'
        ? raw.sizeBytes
        : -1;

  if (!fileNameRaw || !contentTypeRaw || !Number.isFinite(sizeRaw) || sizeRaw < 0) {
    return null;
  }

  return {
    id,
    fileName: fileNameRaw,
    contentType: contentTypeRaw,
    size: Math.floor(sizeRaw),
  };
}

function mapUploadHttpError(status: number, rawText: string, requestId?: string): AppApiError {
  let parsed: unknown = null;
  if (rawText) {
    try {
      parsed = JSON.parse(rawText) as unknown;
    } catch {
      parsed = null;
    }
  }

  if (isRecord(parsed) && typeof parsed.message === 'string' && parsed.message.trim()) {
    const code = isApiErrorCode(parsed.code) ? parsed.code : undefined;
    const reqId = typeof parsed.requestId === 'string' ? parsed.requestId : requestId;
    return new AppApiError({
      kind: 'http',
      status,
      code,
      requestId: reqId,
      message: parsed.message,
    });
  }

  if (status === 401) {
    return new AppApiError({
      kind: 'http',
      status,
      code: 'AUTH_TOKEN_INVALID',
      requestId,
      message: 'Phiên đăng nhập đã hết hiệu lực. Vui lòng đăng nhập lại.',
    });
  }
  if (status === 403) {
    return new AppApiError({
      kind: 'http',
      status,
      code: 'ACCESS_DENIED',
      requestId,
      message: 'Bạn không có quyền gửi tệp vào cuộc trò chuyện này.',
    });
  }
  if (status === 413) {
    return new AppApiError({
      kind: 'http',
      status,
      requestId,
      message: 'Tệp vượt quá dung lượng cho phép.',
    });
  }
  if (status === 415) {
    return new AppApiError({
      kind: 'http',
      status,
      code: 'UNSUPPORTED_MEDIA_TYPE',
      requestId,
      message: 'Định dạng tệp không được máy chủ hỗ trợ.',
    });
  }

  return new AppApiError({
    kind: 'http',
    status,
    requestId,
    message: 'Không thể tải tệp lên lúc này. Vui lòng thử lại.',
  });
}

function performXhrUpload(
  url: string,
  file: NormalizedUploadFile,
  token: string,
  options: {
    onProgress?: (progress: UploadProgressEvent) => void;
    signal?: AbortSignal;
    timeoutMs: number;
  },
): Promise<{ status: number; responseText: string; requestId?: string }> {
  return new Promise((resolve, reject) => {
    if (options.signal?.aborted) {
      reject(new AppApiError({ kind: 'network', message: CANCELLED_MESSAGE }));
      return;
    }

    const xhr = new XMLHttpRequest();
    let settled = false;

    const cleanup = () => {
      if (options.signal) {
        options.signal.removeEventListener('abort', handleAbort);
      }
    };

    const fail = (err: AppApiError) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(err);
    };

    const handleAbort = () => {
      try {
        xhr.abort();
      } catch {
        // Bỏ qua lỗi khi abort sau khi request đã đóng.
      }
      fail(new AppApiError({ kind: 'network', message: CANCELLED_MESSAGE }));
    };

    if (options.signal) {
      options.signal.addEventListener('abort', handleAbort);
    }

    xhr.open('POST', url);
    xhr.withCredentials = false;
    xhr.timeout = options.timeoutMs;
    xhr.setRequestHeader('Accept', 'application/json');
    xhr.setRequestHeader('X-Auth-Client', 'mobile');
    xhr.setRequestHeader('Authorization', `Bearer ${token}`);

    if (xhr.upload) {
      xhr.upload.onprogress = (event) => {
        if (settled) return;
        const total = event.lengthComputable && event.total > 0 ? event.total : file.size;
        const loaded = event.loaded;
        const percent = total > 0 ? Math.min(99, Math.max(0, Math.round((loaded / total) * 100))) : 0;
        options.onProgress?.({ loaded, total, percent });
      };
    }

    xhr.onload = () => {
      if (settled) return;
      settled = true;
      cleanup();
      const requestId = xhr.getResponseHeader('x-request-id') ?? undefined;
      resolve({
        status: xhr.status,
        responseText: xhr.responseText ?? '',
        requestId,
      });
    };

    xhr.onerror = () => {
      fail(
        new AppApiError({
          kind: 'network',
          message: 'Không thể kết nối máy chủ khi tải tệp lên.',
        }),
      );
    };

    xhr.ontimeout = () => {
      fail(
        new AppApiError({
          kind: 'timeout',
          message: 'Hết thời gian tải tệp lên. Vui lòng thử lại.',
        }),
      );
    };

    xhr.onabort = () => {
      fail(new AppApiError({ kind: 'network', message: CANCELLED_MESSAGE }));
    };

    const formData = new FormData();
    formData.append('file', {
      uri: file.uri,
      name: file.fileName,
      type: file.mimeType,
    } as unknown as Blob);

    xhr.send(formData);
  });
}

export async function uploadConversationAttachment(
  conversationId: string,
  candidate: UploadFileCandidate,
  options: UploadAttachmentOptions,
): Promise<UploadedAttachmentMetadata> {
  const normalized = normalizeAttachmentCandidate(candidate, options.expectedKind);
  const baseUrl = getApiBaseUrl();
  const url = `${baseUrl}${API_PREFIX}/conversations/${encodeURIComponent(conversationId)}/attachments`;
  const timeoutMs = options.timeoutMs ?? UPLOAD_TIMEOUT_MS;

  const initialToken = options.getAccessToken();
  if (!initialToken) {
    throw new AppApiError({
      kind: 'http',
      status: 401,
      code: 'AUTH_TOKEN_INVALID',
      message: 'Phiên đăng nhập đã hết hiệu lực. Vui lòng đăng nhập lại.',
    });
  }

  let result = await performXhrUpload(url, normalized, initialToken, {
    onProgress: options.onProgress,
    signal: options.signal,
    timeoutMs,
  });

  if (result.status === 401 && options.refreshAccessToken && !options.signal?.aborted) {
    const refreshedToken = await options.refreshAccessToken(initialToken);
    if (refreshedToken) {
      result = await performXhrUpload(url, normalized, refreshedToken, {
        onProgress: options.onProgress,
        signal: options.signal,
        timeoutMs,
      });
    }
  }

  if (result.status < 200 || result.status >= 300) {
    throw mapUploadHttpError(result.status, result.responseText, result.requestId);
  }

  let parsedJson: unknown = null;
  try {
    parsedJson = JSON.parse(result.responseText) as unknown;
  } catch {
    throw new AppApiError({
      kind: 'invalid_response',
      status: result.status,
      requestId: result.requestId,
      message: 'Phản hồi tải tệp từ máy chủ không đúng định dạng JSON.',
    });
  }

  const metadata = parseAttachmentMetadataResponse(parsedJson);
  if (!metadata) {
    throw new AppApiError({
      kind: 'invalid_response',
      status: result.status,
      requestId: result.requestId,
      message: 'Phản hồi tải tệp từ máy chủ thiếu thông tin hợp lệ.',
    });
  }

  options.onProgress?.({
    loaded: metadata.size || normalized.size,
    total: metadata.size || normalized.size,
    percent: 100,
  });

  if (normalized.kind === 'image') {
    cacheLocalAttachmentUri(metadata.id, normalized.uri);
  }

  return metadata;
}

export function getAttachmentDownloadUrl(attachmentId: string): string {
  const baseUrl = getApiBaseUrl();
  return `${baseUrl}${API_PREFIX}/attachments/${encodeURIComponent(attachmentId)}/download`;
}

function setCachedImageUri(attachmentId: string, uri: string): void {
  if (imageUriCache.has(attachmentId)) {
    imageUriCache.delete(attachmentId);
  }
  imageUriCache.set(attachmentId, uri);
  if (imageUriCache.size > MAX_CACHED_IMAGES) {
    const oldestKey = imageUriCache.keys().next().value;
    if (oldestKey !== undefined) {
      imageUriCache.delete(oldestKey);
    }
  }
}

export function getCachedAttachmentImageUri(attachmentId: string): string | null {
  const cached = imageUriCache.get(attachmentId);
  if (!cached) return null;
  // Refresh LRU order
  imageUriCache.delete(attachmentId);
  imageUriCache.set(attachmentId, cached);
  return cached;
}

export function cacheLocalAttachmentUri(attachmentId: string, localUri: string): void {
  if (!attachmentId || !localUri) return;
  setCachedImageUri(attachmentId, localUri);
}

export function clearAttachmentImageCache(): void {
  imageUriCache.clear();
  inFlightImageFetches.clear();
}

/**
 * Mã hóa RFC 4648 base64 thuần JS (không cần thư viện native hay Buffer, an toàn cho Hermes).
 */
export function bytesToBase64(bytes: Uint8Array): string {
  const len = bytes.length;
  if (len === 0) return '';

  let result = '';
  for (let i = 0; i < len; i += 3) {
    const b1 = bytes[i];
    const hasB2 = i + 1 < len;
    const hasB3 = i + 2 < len;
    const b2 = hasB2 ? bytes[i + 1] : 0;
    const b3 = hasB3 ? bytes[i + 2] : 0;

    const c1 = b1 >> 2;
    const c2 = ((b1 & 0x03) << 4) | (b2 >> 4);
    const c3 = ((b2 & 0x0f) << 2) | (b3 >> 6);
    const c4 = b3 & 0x3f;

    result +=
      BASE64_CHARS[c1] +
      BASE64_CHARS[c2] +
      (hasB2 ? BASE64_CHARS[c3] : '=') +
      (hasB3 ? BASE64_CHARS[c4] : '=');
  }
  return result;
}

async function fetchDownloadResponse(
  url: string,
  token: string,
  timeoutMs: number,
): Promise<Response> {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    return await fetch(url, {
      method: 'GET',
      headers: {
        'X-Auth-Client': 'mobile',
        Authorization: `Bearer ${token}`,
      },
      credentials: 'omit',
      signal: controller.signal,
    });
  } catch {
    if (timedOut) {
      throw new AppApiError({
        kind: 'timeout',
        message: 'Hết thời gian tải ảnh.',
      });
    }
    throw new AppApiError({
      kind: 'network',
      message: 'Không thể kết nối máy chủ để tải ảnh.',
    });
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchAuthenticatedImageDataUri(
  attachmentId: string,
  options: FetchAuthenticatedImageOptions,
): Promise<string> {
  const cached = getCachedAttachmentImageUri(attachmentId);
  if (cached) return cached;

  const existingPromise = inFlightImageFetches.get(attachmentId);
  if (existingPromise) return existingPromise;

  const task = (async () => {
    const initialToken = options.getAccessToken();
    if (!initialToken) {
      throw new AppApiError({
        kind: 'http',
        status: 401,
        code: 'AUTH_TOKEN_INVALID',
        message: 'Phiên đăng nhập đã hết hiệu lực.',
      });
    }

    const url = getAttachmentDownloadUrl(attachmentId);
    const timeoutMs = options.timeoutMs ?? IMAGE_DOWNLOAD_TIMEOUT_MS;

    let response = await fetchDownloadResponse(url, initialToken, timeoutMs);
    if (response.status === 401 && options.refreshAccessToken) {
      const refreshed = await options.refreshAccessToken(initialToken);
      if (refreshed) {
        response = await fetchDownloadResponse(url, refreshed, timeoutMs);
      }
    }

    if (!response.ok) {
      throw new AppApiError({
        kind: 'http',
        status: response.status,
        message:
          response.status === 403
            ? 'Bạn không có quyền xem ảnh này.'
            : 'Không thể tải ảnh.',
      });
    }

    const headerType = response.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase();
    const contentType =
      headerType && headerType.startsWith('image/')
        ? headerType
        : options.fallbackContentType && options.fallbackContentType.startsWith('image/')
          ? options.fallbackContentType
          : 'image/jpeg';

    const buffer = await response.arrayBuffer();
    const dataUri = `data:${contentType};base64,${bytesToBase64(new Uint8Array(buffer))}`;
    setCachedImageUri(attachmentId, dataUri);
    return dataUri;
  })();

  inFlightImageFetches.set(attachmentId, task);
  try {
    return await task;
  } finally {
    inFlightImageFetches.delete(attachmentId);
  }
}
