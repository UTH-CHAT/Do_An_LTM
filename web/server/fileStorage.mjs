import { randomUUID } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';

export const QUOTA_BYTES = 5 * 1024 ** 3;
/** Khớp giới hạn tệp đính kèm ở AttachmentMenu.tsx. */
export const MAX_FILE_BYTES = 100 * 1024 ** 2;

export class StorageError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function cleanFileName(raw) {
  const base = String(raw ?? '').split(/[/\\]/).pop() ?? '';
  const safe = base.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 200);
  return safe && safe !== '.' && safe !== '..' ? safe : 'tep-khong-ten';
}

/**
 * Kho tệp trên ổ cứng: nội dung nằm ở `<rootDir>/<uuid>`, metadata ở `<rootDir>/index.json`.
 * Tên tệp người dùng không bao giờ tham gia vào đường dẫn vật lý.
 */
export function createFileStorage(rootDir) {
  const indexPath = path.join(rootDir, 'index.json');
  const pathOf = (id) => path.join(rootDir, id);
  let queue = Promise.resolve();

  // Các thao tác đọc/ghi index chạy tuần tự để hai yêu cầu đồng thời không ghi đè nhau.
  function exclusive(task) {
    const run = queue.then(task);
    queue = run.catch(() => {});
    return run;
  }

  async function init() {
    await fs.mkdir(rootDir, { recursive: true });
    // Thư mục tự loại mình khỏi Git.
    await fs.writeFile(path.join(rootDir, '.gitignore'), '*\n');
  }

  async function readIndex() {
    try {
      return JSON.parse(await fs.readFile(indexPath, 'utf8'));
    } catch (error) {
      if (error.code === 'ENOENT') return [];
      // Không ghi đè index hỏng: ném lỗi để người vận hành kiểm tra.
      throw new StorageError(500, 'INDEX_UNREADABLE', 'Không đọc được chỉ mục kho tệp.');
    }
  }

  async function writeIndex(entries) {
    const temp = `${indexPath}.${randomUUID()}.tmp`;
    await fs.writeFile(temp, JSON.stringify(entries, null, 2));
    await fs.rename(temp, indexPath);
  }

  async function snapshot(entries) {
    const items = await Promise.all(
      entries.map(async (entry) => {
        const stat = await fs.stat(pathOf(entry.id)).catch(() => null);
        return { ...entry, size: stat?.size ?? 0, available: Boolean(stat) };
      }),
    );
    const usedBytes = items.reduce((sum, item) => sum + item.size, 0);
    const disk = await fs.statfs(rootDir).catch(() => null);
    const quotaLeft = Math.max(0, QUOTA_BYTES - usedBytes);
    return {
      items,
      usedBytes,
      quotaBytes: QUOTA_BYTES,
      availableBytes: disk ? Math.min(quotaLeft, disk.bavail * disk.bsize) : quotaLeft,
    };
  }

  const ownedBy = (ownerId, entries) => entries.filter((entry) => entry.ownerId === ownerId);

  return {
    init,

    list: (ownerId) => exclusive(async () => snapshot(ownedBy(ownerId, await readIndex()))),

    async find(id) {
      const entry = (await exclusive(readIndex)).find((item) => item.id === id);
      const stat = entry && (await fs.stat(pathOf(entry.id)).catch(() => null));
      if (!stat) throw new StorageError(404, 'FILE_NOT_FOUND', 'Tệp không còn trên ổ cứng.');
      return { entry, path: pathOf(entry.id), size: stat.size };
    },

    async save(stream, ownerId, { name, mimeType, conversationId, messageId }) {
      const id = randomUUID();
      const partPath = `${pathOf(id)}.part`;
      let size = 0;
      const limiter = new Transform({
        transform(chunk, _encoding, done) {
          size += chunk.length;
          if (size > MAX_FILE_BYTES) {
            done(new StorageError(413, 'FILE_TOO_LARGE', 'Tệp vượt quá giới hạn 100 MB.'));
          } else {
            done(null, chunk);
          }
        },
      });

      try {
        await pipeline(stream, limiter, createWriteStream(partPath, { flags: 'wx' }));
        return await exclusive(async () => {
          const entries = await readIndex();
          // Gửi lại cùng một tin nhắn không tạo bản lưu thứ hai.
          const owned = ownedBy(ownerId, entries);
          const existing = messageId && owned.find(
            (item) => item.messageId === messageId && item.conversationId === (conversationId || null),
          );
          if (existing) {
            await fs.rm(partPath, { force: true });
            return snapshot(owned);
          }
          const { availableBytes, usedBytes } = await snapshot(owned);
          // Tệp .part đã chiếm chỗ trên đĩa nên chỉ cần so với hạn mức.
          if (usedBytes + size > QUOTA_BYTES || availableBytes <= 0) {
            throw new StorageError(507, 'QUOTA_EXCEEDED', 'Không đủ dung lượng để lưu tệp.');
          }
          await fs.rename(partPath, pathOf(id));
          const next = [
            {
              id,
              ownerId,
              name: cleanFileName(name),
              mimeType: mimeType || 'application/octet-stream',
              savedAt: new Date().toISOString(),
              pinned: false,
              conversationId: conversationId || null,
              messageId: messageId || null,
            },
            ...entries,
          ];
          try {
            await writeIndex(next);
          } catch (error) {
            await fs.rm(pathOf(id), { force: true });
            throw error;
          }
          return snapshot(ownedBy(ownerId, next));
        });
      } catch (error) {
        await fs.rm(partPath, { force: true }).catch(() => {});
        throw error;
      }
    },

    setPinned: (ownerId, id, pinned) =>
      exclusive(async () => {
        const entries = await readIndex();
        if (!ownedBy(ownerId, entries).some((item) => item.id === id)) {
          throw new StorageError(404, 'FILE_NOT_FOUND', 'Không tìm thấy tệp.');
        }
        const next = entries.map((item) => (item.id === id ? { ...item, pinned } : item));
        await writeIndex(next);
        return snapshot(ownedBy(ownerId, next));
      }),

    /** Xóa vật lý bằng fs.unlink. Tệp không xóa được vẫn giữ trong danh sách và nằm trong `failedIds`. */
    remove: (ownerId, ids, { keepPinned = false } = {}) =>
      exclusive(async () => {
        const entries = await readIndex();
        const requested = new Set(ids);
        const deletedIds = [];
        const failedIds = [];
        for (const entry of ownedBy(ownerId, entries)) {
          if (!requested.has(entry.id) || (keepPinned && entry.pinned)) continue;
          try {
            await fs.unlink(pathOf(entry.id));
            deletedIds.push(entry.id);
          } catch (error) {
            (error.code === 'ENOENT' ? deletedIds : failedIds).push(entry.id);
          }
        }
        const deleted = new Set(deletedIds);
        const next = entries.filter((entry) => !deleted.has(entry.id));
        if (deletedIds.length > 0) await writeIndex(next);
        return { ...(await snapshot(ownedBy(ownerId, next))), deletedIds, failedIds };
      }),
  };
}
