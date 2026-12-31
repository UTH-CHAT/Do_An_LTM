import type { AttachmentItem, AttachmentKind } from '@/data/mockChat';
import { saveFileWithPicker } from '@/lib/download';
import { authorizedFetch, getSession, getSessionToken, SessionEndedError } from './session';

export const MAX_REALTIME_IMAGE_BYTES = 20 * 1024 * 1024;
export const MAX_REALTIME_DOCUMENT_BYTES = 50 * 1024 * 1024;

const REALTIME_IMAGE_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp', 'gif']);
const REALTIME_DOCUMENT_EXTENSIONS = new Set(['pdf', 'docx', 'xlsx']);
const ATTACHMENT_HEADER_PATTERN =
  /^\[uth-attachment:(image|file)\|id=([1-9][0-9]{0,63})\|name=([^|\]]*)\|type=([^|\]]*)\|size=([0-9]+)\]$/;
const MARKDOWN_ATTACHMENT_PATTERN =
  /^!\[([^\]]*)\]\((?:https?:\/\/[^/\s]+)?\/api\/v1\/attachments\/([1-9][0-9]{0,63})\/download\)$/;
const DIRECT_DOWNLOAD_URL_PATTERN =
  /^(?:https?:\/\/[^/\s]+)?\/api\/v1\/attachments\/([1-9][0-9]{0,63})\/download$/;
const IMAGE_EXTENSION_PATTERN = /\.(jpe?g|png|webp|gif)$/i;

function safeDecodeURIComponent(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export interface UploadedAttachment {
  id: string;
  fileName: string;
  contentType: string;
  size: number;
}

export function formatAttachmentSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
}

export function getExtension(fileName: string): string {
  const idx = fileName.lastIndexOf('.');
  return idx >= 0 ? fileName.slice(idx + 1).toLowerCase() : '';
}

export function attachmentKindFromMeta(fileName: string, contentType = ''): AttachmentKind {
  const ext = getExtension(fileName);
  if (REALTIME_IMAGE_EXTENSIONS.has(ext) || contentType.startsWith('image/')) return 'picture';
  if (ext === 'pdf' || contentType === 'application/pdf') return 'pdf';
  if (ext === 'docx' || ext === 'doc' || contentType.includes('wordprocessingml')) return 'word';
  return 'file';
}

export function validateRealtimeFile(file: File): string | null {
  if (file.size <= 0) {
    return `Tệp "${file.name}" rỗng hoặc không hợp lệ.`;
  }
  const ext = getExtension(file.name);
  if (REALTIME_IMAGE_EXTENSIONS.has(ext)) {
    if (file.size > MAX_REALTIME_IMAGE_BYTES) {
      return `Ảnh "${file.name}" vượt quá giới hạn tối đa 20 MB.`;
    }
    return null;
  }
  if (REALTIME_DOCUMENT_EXTENSIONS.has(ext)) {
    if (file.size > MAX_REALTIME_DOCUMENT_BYTES) {
      return `Tài liệu "${file.name}" vượt quá giới hạn tối đa 50 MB.`;
    }
    return null;
  }
  return `Không hỗ trợ tệp "${file.name}". Chỉ hỗ trợ ảnh (JPG, PNG, WebP, GIF ≤ 20 MB) và tài liệu (PDF, DOCX, XLSX ≤ 50 MB).`;
}

export function encodeAttachmentMessage(text: string, uploaded: UploadedAttachment): string {
  const kind =
    attachmentKindFromMeta(uploaded.fileName, uploaded.contentType) === 'picture'
      ? 'image'
      : 'file';
  const safeSize =
    Number.isFinite(uploaded.size) && uploaded.size >= 0 ? Math.floor(uploaded.size) : 0;
  const header = [
    `[uth-attachment:${kind}`,
    `id=${uploaded.id}`,
    `name=${encodeURIComponent(uploaded.fileName)}`,
    `type=${encodeURIComponent(uploaded.contentType)}`,
    `size=${safeSize}]`,
  ].join('|');

  const trimmed = text.trim();
  return trimmed ? `${header}\n${trimmed}` : header;
}

export function parseAttachmentMessage(rawText: string): {
  text: string;
  attachment?: AttachmentItem;
} {
  if (!rawText) return { text: '' };

  const newlineIdx = rawText.indexOf('\n');
  const firstLine = (newlineIdx === -1 ? rawText : rawText.slice(0, newlineIdx)).trim();
  const rest = newlineIdx === -1 ? '' : rawText.slice(newlineIdx + 1).trim();

  const headerMatch = ATTACHMENT_HEADER_PATTERN.exec(firstLine);
  if (headerMatch) {
    const [, kindRaw, id, encodedName, encodedType, sizeRaw] = headerMatch;
    const size = Number(sizeRaw);
    if (Number.isSafeInteger(size) && size >= 0) {
      const isImage = kindRaw === 'image';
      const fileName =
        safeDecodeURIComponent(encodedName) || (isImage ? `image-${id}.jpg` : `file-${id}`);
      const contentType =
        safeDecodeURIComponent(encodedType) ||
        (isImage ? 'image/jpeg' : 'application/octet-stream');

      return {
        text: rest,
        attachment: {
          attachmentId: id,
          kind: isImage ? 'picture' : attachmentKindFromMeta(fileName, contentType),
          fileName,
          size: formatAttachmentSize(size),
        },
      };
    }
  }

  const markdownMatch = MARKDOWN_ATTACHMENT_PATTERN.exec(firstLine);
  if (markdownMatch) {
    const [, altRaw, id] = markdownMatch;
    const fileName = altRaw.trim() || `image-${id}.jpg`;
    return {
      text: rest,
      attachment: {
        attachmentId: id,
        kind: 'picture',
        fileName,
        size: '0 B',
      },
    };
  }

  const directMatch = DIRECT_DOWNLOAD_URL_PATTERN.exec(firstLine);
  if (directMatch) {
    const [, id] = directMatch;
    const isImage = IMAGE_EXTENSION_PATTERN.test(rest);
    const fileName = isImage ? `image-${id}.jpg` : `file-${id}`;
    return {
      text: rest,
      attachment: {
        attachmentId: id,
        kind: isImage ? 'picture' : 'file',
        fileName,
        size: '0 B',
      },
    };
  }

  return { text: rawText };
}

export function formatAttachmentPreviewText(rawText: string): string {
  const { text, attachment } = parseAttachmentMessage(rawText);
  if (!attachment) return rawText;
  if (attachment.kind === 'picture') {
    return text ? `[Hình ảnh] ${text}` : '[Hình ảnh]';
  }
  return text ? `[Tệp] ${attachment.fileName} · ${text}` : `[Tệp] ${attachment.fileName}`;
}

export async function uploadAttachment(
  conversationServerId: string,
  file: File,
  options: {
    onProgress?: (percent: number) => void;
    signal?: AbortSignal;
  } = {},
): Promise<UploadedAttachment> {
  const validationError = validateRealtimeFile(file);
  if (validationError) {
    throw new Error(validationError);
  }

  const owner = getSession();
  if (!owner) {
    throw new SessionEndedError('expired');
  }
  const token = await getSessionToken(owner);

  return await new Promise<UploadedAttachment>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `/api/v1/conversations/${encodeURIComponent(conversationServerId)}/attachments`);
    xhr.setRequestHeader('Authorization', `Bearer ${token}`);

    const onAbort = () => {
      xhr.abort();
      reject(new DOMException('Upload cancelled', 'AbortError'));
    };

    if (options.signal) {
      if (options.signal.aborted) {
        onAbort();
        return;
      }
      options.signal.addEventListener('abort', onAbort, { once: true });
    }

    const cleanup = () => {
      options.signal?.removeEventListener('abort', onAbort);
    };

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        const percent = Math.min(100, Math.round((event.loaded / event.total) * 100));
        options.onProgress?.(percent);
      }
    };

    xhr.onload = () => {
      cleanup();
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const data = JSON.parse(xhr.responseText) as UploadedAttachment;
          options.onProgress?.(100);
          resolve(data);
        } catch {
          reject(new Error('Phản hồi tải tệp từ máy chủ không hợp lệ.'));
        }
        return;
      }

      let message = `Tải tệp "${file.name}" thất bại (HTTP ${xhr.status}).`;
      try {
        const err = JSON.parse(xhr.responseText) as { message?: unknown } | null;
        if (typeof err?.message === 'string' && err.message.trim()) {
          message = err.message.trim();
        }
      } catch {
        if (xhr.status === 413) {
          message = `Tệp "${file.name}" vượt quá giới hạn dung lượng cho phép.`;
        }
      }
      reject(new Error(message));
    };

    xhr.onerror = () => {
      cleanup();
      reject(new Error(`Không thể tải "${file.name}" lên máy chủ. Vui lòng kiểm tra kết nối.`));
    };

    xhr.onabort = () => {
      cleanup();
      reject(new DOMException('Upload cancelled', 'AbortError'));
    };

    const formData = new FormData();
    formData.append('file', file);
    xhr.send(formData);
  });
}

const previewBlobCache = new Map<string, Promise<string>>();

export function fetchAttachmentPreviewUrl(attachmentId: string): Promise<string> {
  const cached = previewBlobCache.get(attachmentId);
  if (cached) return cached;

  const controller = new AbortController();
  const pending = authorizedFetch(`/api/v1/attachments/${encodeURIComponent(attachmentId)}/download`, {
    cache: 'no-store',
    signal: controller.signal,
    timeoutMs: 30_000,
  })
    .then(async (response) => {
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const blob = await response.blob();
      return URL.createObjectURL(blob);
    })
    .catch((err) => {
      previewBlobCache.delete(attachmentId);
      throw err;
    });

  previewBlobCache.set(attachmentId, pending);
  return pending;
}

export async function downloadAttachment(
  attachmentId: string,
  fileName: string,
  fallbackInfo?: string,
): Promise<void> {
  const controller = new AbortController();
  const response = await authorizedFetch(
    `/api/v1/attachments/${encodeURIComponent(attachmentId)}/download`,
    {
      cache: 'no-store',
      signal: controller.signal,
      timeoutMs: 60_000,
    },
  );
  if (!response.ok) {
    let message = `Không thể tải xuống "${fileName}" (HTTP ${response.status}).`;
    try {
      const err = (await response.json()) as { message?: unknown } | null;
      if (typeof err?.message === 'string' && err.message.trim()) {
        message = err.message.trim();
      }
    } catch {
      // ignore
    }
    throw new Error(message);
  }
  const blob = await response.blob();
  const tempUrl = URL.createObjectURL(blob);
  try {
    await saveFileWithPicker(fileName, tempUrl, fallbackInfo);
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(tempUrl), 1000);
  }
}
