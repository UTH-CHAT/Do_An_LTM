/**
 * Định dạng tin nhắn chứa tệp đính kèm dùng chung cho `W3-IOS-12` (ảnh) và `W3-IOS-13` (tài liệu).
 *
 * Vì `docs/contracts/realtime-protocol.md` hiện truyền `payload.text` qua STOMP `MESSAGE`
 * (chưa có trường `attachments[]` riêng ở backend), mobile mã hóa metadata tệp vào dòng đầu
 * của `text` kèm caption tùy chọn ở các dòng sau. Có fallback đọc định dạng Markdown ảnh
 * (`![alt](.../api/v1/attachments/<id>/download)`) hoặc URL download trực tiếp để tương thích Web.
 */

export type ChatAttachmentKind = 'image' | 'file';

export interface ChatAttachmentRef {
  kind: ChatAttachmentKind;
  id: string;
  fileName: string;
  contentType: string;
  size: number;
}

export interface ParsedAttachmentMessage {
  attachment: ChatAttachmentRef;
  caption: string;
}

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

export function formatByteSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function encodeAttachmentMessageText(
  attachment: ChatAttachmentRef,
  caption?: string,
): string {
  const safeSize = Number.isFinite(attachment.size) && attachment.size >= 0
    ? Math.floor(attachment.size)
    : 0;
  const header = [
    `[uth-attachment:${attachment.kind}`,
    `id=${attachment.id}`,
    `name=${encodeURIComponent(attachment.fileName)}`,
    `type=${encodeURIComponent(attachment.contentType)}`,
    `size=${safeSize}]`,
  ].join('|');

  const trimmedCaption = caption?.trim();
  return trimmedCaption ? `${header}\n${trimmedCaption}` : header;
}

export function parseAttachmentMessageText(text: string): ParsedAttachmentMessage | null {
  if (!text) return null;

  const newlineIdx = text.indexOf('\n');
  const firstLine = (newlineIdx === -1 ? text : text.slice(0, newlineIdx)).trim();
  const rest = newlineIdx === -1 ? '' : text.slice(newlineIdx + 1).trim();

  const headerMatch = ATTACHMENT_HEADER_PATTERN.exec(firstLine);
  if (headerMatch) {
    const [, kindRaw, id, encodedName, encodedType, sizeRaw] = headerMatch;
    const size = Number(sizeRaw);
    if (!Number.isSafeInteger(size) || size < 0) {
      return null;
    }

    const kind: ChatAttachmentKind = kindRaw === 'image' ? 'image' : 'file';
    const fileName = safeDecodeURIComponent(encodedName) || (kind === 'image' ? `image-${id}.jpg` : `file-${id}`);
    const contentType =
      safeDecodeURIComponent(encodedType) ||
      (kind === 'image' ? 'image/jpeg' : 'application/octet-stream');

    return {
      attachment: { kind, id, fileName, contentType, size },
      caption: rest,
    };
  }

  const markdownMatch = MARKDOWN_ATTACHMENT_PATTERN.exec(firstLine);
  if (markdownMatch) {
    const [, altRaw, id] = markdownMatch;
    const fileName = altRaw.trim() || `image-${id}.jpg`;
    return {
      attachment: {
        kind: 'image',
        id,
        fileName,
        contentType: 'image/jpeg',
        size: 0,
      },
      caption: rest,
    };
  }

  const directMatch = DIRECT_DOWNLOAD_URL_PATTERN.exec(firstLine);
  if (directMatch) {
    const [, id] = directMatch;
    const inferredKind: ChatAttachmentKind = IMAGE_EXTENSION_PATTERN.test(rest) ? 'image' : 'file';
    return {
      attachment: {
        kind: inferredKind,
        id,
        fileName: inferredKind === 'image' ? `image-${id}.jpg` : `file-${id}`,
        contentType: inferredKind === 'image' ? 'image/jpeg' : 'application/octet-stream',
        size: 0,
      },
      caption: rest,
    };
  }

  return null;
}

export function formatAttachmentPreviewText(text: string): string {
  const parsed = parseAttachmentMessageText(text);
  if (!parsed) return text;

  const { attachment, caption } = parsed;
  if (attachment.kind === 'image') {
    return caption ? `[Hình ảnh] ${caption}` : '[Hình ảnh]';
  }
  return caption ? `[Tệp] ${attachment.fileName} · ${caption}` : `[Tệp] ${attachment.fileName}`;
}
