/**
 * Kho tệp cục bộ. Phía máy chủ là `web/server/fileStoragePlugin.mjs`, chạy cùng `vite dev`
 * và `vite preview`; Backend chỉ có API tải lên/tải xuống tệp đính kèm,
 * chưa có liệt kê, ghim và xóa; việc gửi tệp trong phòng thật vẫn đi qua `attachments.ts`.
 */
const BASE = '/local-api/files';
const CLIENT_HEADER = { 'X-UTH-Files': '1' };

export interface StoredFile {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  savedAt: string;
  pinned: boolean;
  /** false khi có metadata nhưng tệp vật lý đã mất khỏi ổ cứng. */
  available: boolean;
  conversationId: string | null;
  /** Id tin nhắn cục bộ, hoặc `attachmentId` của backend với phòng thật. */
  messageId: string | null;
}

export interface StorageSnapshot {
  items: StoredFile[];
  usedBytes: number;
  quotaBytes: number;
  availableBytes: number;
}

export interface DeleteResult extends StorageSnapshot {
  deletedIds: string[];
  failedIds: string[];
}

export type FileType =
  | 'pdf' | 'word' | 'excel' | 'powerpoint' | 'text'
  | 'image' | 'video' | 'audio' | 'archive' | 'other';
export type FileFilter = 'all' | 'document' | 'image' | 'video' | 'other' | 'pinned';
export type FileSort = 'newest' | 'oldest' | 'largest';
export type StorageGroup = 'media' | 'archive' | 'document';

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

export function getFileType(file: Pick<StoredFile, 'name' | 'mimeType'>): FileType {
  const major = file.mimeType.split('/')[0];
  if (major === 'image' || major === 'video' || major === 'audio') return major;
  return EXTENSIONS[getExtension(file.name)] ?? 'other';
}

export function getStorageGroup(file: StoredFile): StorageGroup {
  const type = getFileType(file);
  if (type === 'image' || type === 'video') return 'media';
  return type === 'archive' || type === 'audio' || type === 'other' ? 'archive' : 'document';
}

export function matchesFilter(file: StoredFile, filter: FileFilter): boolean {
  switch (filter) {
    case 'all': return true;
    case 'pinned': return file.pinned;
    case 'image':
    case 'video': return getFileType(file) === filter;
    case 'document': return getStorageGroup(file) === 'document';
    case 'other': return getStorageGroup(file) === 'archive';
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

export function sumSizes(files: StoredFile[]): number {
  return files.reduce((total, file) => total + file.size, 0);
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

/** Tổng dung lượng luôn hiển thị từ đơn vị MB trở lên. */
export function formatTotal(bytes: number): string {
  if (bytes >= 1024 ** 3) return formatBytes(bytes);
  const mb = bytes / 1024 ** 2;
  if (bytes > 0 && mb < 0.01) return '< 0,01 MB';
  return `${mb.toLocaleString('vi-VN', { maximumFractionDigits: mb < 1 ? 2 : 1 })} MB`;
}

/** Nơi chạy ứng dụng không có kho tệp (bản build tĩnh) hoặc không cho dùng (mở từ máy khác). */
export class StorageUnavailableError extends Error {}

async function request<T>(ownerId: string, path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${BASE}${path}`, {
      ...init,
      headers: { ...CLIENT_HEADER, 'X-Owner-Id': encodeURIComponent(ownerId), ...init?.headers },
    });
  } catch {
    throw new Error('Không kết nối được kho tệp.');
  }
  // Khi thiếu lớp lưu trữ, máy chủ tĩnh trả về index.html thay vì JSON.
  if (!response.headers.get('content-type')?.includes('application/json')) {
    throw new StorageUnavailableError('Kho tệp chưa chạy trên máy chủ này.');
  }
  const body = (await response.json()) as T & { code?: string; message?: string };
  if (body.code === 'LOCAL_ONLY') throw new StorageUnavailableError(body.message);
  if (!response.ok) throw new Error(body.message ?? 'Kho tệp gặp lỗi.');
  return body;
}

const jsonBody = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

export const listFiles = (ownerId: string) => request<StorageSnapshot>(ownerId, '');

export const setFilePinned = (ownerId: string, id: string, pinned: boolean) =>
  request<StorageSnapshot>(ownerId, `/${id}`, jsonBody('PATCH', { pinned }));

/** Xóa vĩnh viễn tệp vật lý trên ổ cứng. */
export const deleteFiles = (ownerId: string, ids: string[], keepPinned = false) =>
  request<DeleteResult>(ownerId, '/delete', jsonBody('POST', { ids, keepPinned }));

export const getContentUrl = (id: string) => `${BASE}/${id}/content`;

export function downloadFile(file: StoredFile) {
  const link = document.createElement('a');
  link.href = `${getContentUrl(file.id)}?download`;
  link.download = file.name;
  document.body.append(link);
  link.click();
  link.remove();
}

/** Lưu tệp đính kèm vừa gửi trong Trò chuyện. `source` là tệp gốc, hoặc blob:/data: URL do trình duyệt giữ. */
export async function archiveChatAttachment(
  ownerId: string,
  fileName: string,
  source: string | File,
  origin: { conversationId: string; messageId: string },
): Promise<void> {
  const blob = typeof source === 'string' ? await (await fetch(source)).blob() : source;
  await request<StorageSnapshot>(ownerId, '', {
    method: 'POST',
    headers: {
      'Content-Type': blob.type || 'application/octet-stream',
      'X-File-Name': encodeURIComponent(fileName),
      'X-Conversation-Id': encodeURIComponent(origin.conversationId),
      'X-Message-Id': encodeURIComponent(origin.messageId),
    },
    body: blob,
  });
}
