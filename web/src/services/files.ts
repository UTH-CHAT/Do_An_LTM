import { authorizedFetch, SessionEndedError } from './session';
import { toRoomId } from './conversations';

/** Tệp đã gửi trong các phòng của mình, đọc qua `GET /api/v1/attachments` (docs/contracts/openapi.yaml). */
const PAGE_SIZE = 100;
const REQUEST_TIMEOUT_MS = 15_000;
const ID_PATTERN = /^[1-9][0-9]{0,18}$/;
const PINS_KEY_PREFIX = 'uth-chat-file-pins-v1:';

export interface SharedFile {
  /** Id tệp đính kèm do backend cấp. */
  id: string;
  name: string;
  mimeType: string;
  size: number;
  sentAt: string;
  /** Id phòng trong giao diện (đã qua `toRoomId`). */
  conversationId: string;
  uploaderId: string;
  uploaderName: string;
  /** Tin nhắn đầu tiên chứa tệp, cùng giá trị với `ChatMessage.id`. */
  messageId: string;
}

export interface PinnableFile extends SharedFile {
  pinned: boolean;
}

/** Tệp kèm phần chỉ dùng để hiển thị trên trang Tệp. */
export interface FileEntry extends PinnableFile {
  senderLabel: string;
  roomName: string;
}

export type FileType =
  | 'pdf' | 'word' | 'excel' | 'powerpoint' | 'text'
  | 'image' | 'video' | 'audio' | 'archive' | 'other';
export type FileFilter = 'all' | 'document' | 'image' | 'video' | 'other' | 'pinned';
export type FileSort = 'newest' | 'oldest' | 'largest';

const EXTENSIONS: Record<string, FileType> = {
  pdf: 'pdf',
  doc: 'word', docx: 'word', odt: 'word', rtf: 'word',
  xls: 'excel', xlsx: 'excel', csv: 'excel', ods: 'excel',
  ppt: 'powerpoint', pptx: 'powerpoint', odp: 'powerpoint',
  txt: 'text', md: 'text',
  zip: 'archive', rar: 'archive', '7z': 'archive', tar: 'archive', gz: 'archive',
};

export const FILE_TYPE_LABELS: Record<FileType, string> = {
  pdf: 'PDF',
  word: 'Word',
  excel: 'Excel',
  powerpoint: 'PowerPoint',
  text: 'Văn bản',
  image: 'Hình ảnh',
  video: 'Video',
  audio: 'Âm thanh',
  archive: 'Tệp nén',
  other: 'Khác',
};

export function getExtension(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : '';
}

export function getFileType(file: Pick<SharedFile, 'name' | 'mimeType'>): FileType {
  const major = file.mimeType.split('/')[0];
  if (major === 'image' || major === 'video' || major === 'audio') return major;
  return EXTENSIONS[getExtension(file.name)] ?? 'other';
}

const DOCUMENT_TYPES = new Set<FileType>(['pdf', 'word', 'excel', 'powerpoint', 'text']);

export function matchesFilter(file: PinnableFile, filter: FileFilter): boolean {
  const type = getFileType(file);
  switch (filter) {
    case 'all': return true;
    case 'pinned': return file.pinned;
    case 'image':
    case 'video': return type === filter;
    case 'document': return DOCUMENT_TYPES.has(type);
    case 'other': return type !== 'image' && type !== 'video' && !DOCUMENT_TYPES.has(type);
  }
}

/** Bỏ dấu tiếng Việt và coi `_`, `-` như dấu cách: gõ "ke hoach" tìm được `Ke_hoach.docx`. */
export function normalizeSearch(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .replace(/[\s_-]+/g, ' ')
    .toLowerCase()
    .trim();
}

export function formatBytes(bytes: number): string {
  const units = ['B', 'KB', 'MB', 'GB'];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value.toLocaleString('vi-VN', { maximumFractionDigits: unit === 0 ? 0 : 1 })} ${units[unit]}`;
}

/** Không còn quyền xem: phải bỏ cả danh sách đang hiện. */
export class FilesAccessError extends Error {}

interface AttachmentPage {
  items: SharedFile[];
  nextBeforeId: string | null;
}

function parsePage(body: unknown): AttachmentPage | null {
  const page = body as { items?: unknown; nextBeforeId?: unknown } | null;
  if (!Array.isArray(page?.items)) return null;
  const next = page.nextBeforeId;
  if (next !== null && !(typeof next === 'string' && ID_PATTERN.test(next))) return null;

  const items: SharedFile[] = [];
  for (const raw of page.items as (Record<string, unknown> | null)[]) {
    if (
      typeof raw?.id !== 'string'
      || typeof raw.fileName !== 'string'
      || typeof raw.contentType !== 'string'
      || typeof raw.size !== 'number'
      || typeof raw.conversationId !== 'string'
      || typeof raw.uploaderId !== 'string'
      || typeof raw.uploaderName !== 'string'
      || typeof raw.messageId !== 'string'
      || typeof raw.createdAt !== 'string'
      || Number.isNaN(Date.parse(raw.createdAt))
    ) return null;
    items.push({
      id: raw.id,
      name: raw.fileName,
      mimeType: raw.contentType,
      size: raw.size,
      sentAt: raw.createdAt,
      conversationId: toRoomId(raw.conversationId),
      uploaderId: raw.uploaderId,
      uploaderName: raw.uploaderName,
      messageId: raw.messageId,
    });
  }
  return { items, nextBeforeId: next };
}

async function fetchPage(
  signal: AbortSignal,
  conversationId: string | null,
  beforeId: string | null,
): Promise<AttachmentPage> {
  const params = new URLSearchParams({ limit: String(PAGE_SIZE) });
  if (conversationId) params.set('conversationId', conversationId);
  if (beforeId) params.set('beforeId', beforeId);

  let response: Response;
  try {
    response = await authorizedFetch(`/api/v1/attachments?${params}`, {
      cache: 'no-store',
      signal,
      timeoutMs: REQUEST_TIMEOUT_MS,
    });
  } catch (error) {
    if (signal.aborted || error instanceof SessionEndedError) throw error;
    throw new Error('Không kết nối được tới máy chủ.');
  }
  if (response.status === 403) throw new FilesAccessError('Bạn không có quyền xem tệp của phòng này.');
  if (!response.ok) throw new Error(`Máy chủ chưa trả được danh sách tệp (HTTP ${response.status}).`);

  const page = parsePage(await response.json().catch(() => null));
  if (!page) throw new Error('Phản hồi danh sách tệp từ máy chủ không hợp lệ.');
  return page;
}

/**
 * Tải lần lượt mọi trang, mới nhất trước.
 *
 * @param conversationId id phòng của backend, `null` để lấy mọi phòng
 */
export async function listFiles(
  signal: AbortSignal,
  conversationId: string | null,
): Promise<SharedFile[]> {
  const files: SharedFile[] = [];
  const seenCursors = new Set<string>();
  let beforeId: string | null = null;
  do {
    const page: AttachmentPage = await fetchPage(signal, conversationId, beforeId);
    files.push(...page.items);
    beforeId = page.nextBeforeId;
    if (beforeId !== null) {
      // Cursor lặp lại thì vòng lặp sẽ không bao giờ dừng.
      if (seenCursors.has(beforeId)) throw new Error('Phản hồi danh sách tệp từ máy chủ không hợp lệ.');
      seenCursors.add(beforeId);
    }
  } while (beforeId !== null);
  return files;
}

/** Ghim chỉ nằm trên trình duyệt này, tách theo tài khoản và chỉ lưu id tệp. */
export function loadPinnedIds(accountId: string): Set<string> {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(PINS_KEY_PREFIX + accountId) ?? '[]');
    return new Set(Array.isArray(stored) ? stored.filter((id) => typeof id === 'string') : []);
  } catch {
    return new Set();
  }
}

/** Đọc lại trước khi ghi để không làm mất ghim vừa đặt ở tab khác. Ném lỗi nếu trình duyệt không cho lưu. */
export function setFilePinned(accountId: string, id: string, pinned: boolean): Set<string> {
  const ids = loadPinnedIds(accountId);
  if (pinned) ids.add(id);
  else ids.delete(id);
  localStorage.setItem(PINS_KEY_PREFIX + accountId, JSON.stringify([...ids]));
  return ids;
}
