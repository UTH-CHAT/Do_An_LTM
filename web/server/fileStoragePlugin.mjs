import { createReadStream } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createFileStorage, StorageError } from './fileStorage.mjs';

const BASE = '/local-api/files';
const MAX_JSON_BYTES = 1024 * 1024;

/** Nằm ngoài `web/` để Vite không phục vụ trực tiếp và không theo dõi thay đổi. */
export const STORAGE_DIR =
  process.env.UTH_FILES_DIR ||
  path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../storage/files');

function sendJson(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

async function readJson(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_JSON_BYTES) throw new StorageError(413, 'BODY_TOO_LARGE', 'Yêu cầu quá lớn.');
    chunks.push(chunk);
  }
  try {
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (body && typeof body === 'object') return body;
  } catch {
    // Rơi xuống lỗi chung bên dưới.
  }
  throw new StorageError(400, 'INVALID_JSON', 'Nội dung yêu cầu không hợp lệ.');
}

function decodeHeader(value) {
  try {
    return decodeURIComponent(String(value ?? ''));
  } catch {
    throw new StorageError(400, 'INVALID_HEADER', 'Thông tin tệp không hợp lệ.');
  }
}

function parseRange(header, size) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header ?? '');
  if (!match || (!match[1] && !match[2])) return null;
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  return start <= end && start < size ? { start, end } : 'invalid';
}

async function sendContent(req, res, storage, id, download) {
  const { entry, path: filePath, size } = await storage.find(id);
  const isMedia = /^(image|video|audio)\/[\w.+-]+$/.test(entry.mimeType);
  const inline = isMedia && !download;
  const encoded = encodeURIComponent(entry.name).replace(/['()*]/g, (char) =>
    `%${char.charCodeAt(0).toString(16).toUpperCase()}`);

  res.setHeader('Content-Type', isMedia ? entry.mimeType : 'application/octet-stream');
  res.setHeader('Content-Disposition', `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encoded}`);
  res.setHeader('Cache-Control', 'private, no-cache');
  res.setHeader('Accept-Ranges', 'bytes');
  // Tệp do người dùng gửi (kể cả SVG) không được chạy script trên origin của ứng dụng.
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Security-Policy', "sandbox; default-src 'none'; style-src 'unsafe-inline'");

  const range = parseRange(req.headers.range, size);
  if (range === 'invalid') {
    res.statusCode = 416;
    res.setHeader('Content-Range', `bytes */${size}`);
    res.end();
    return;
  }
  res.statusCode = range ? 206 : 200;
  if (range) res.setHeader('Content-Range', `bytes ${range.start}-${range.end}/${size}`);
  res.setHeader('Content-Length', range ? range.end - range.start + 1 : size);
  if (req.method === 'HEAD') {
    res.end();
    return;
  }
  const stream = createReadStream(filePath, range ?? {});
  stream.on('error', () => res.destroy());
  res.on('close', () => stream.destroy());
  stream.pipe(res);
}

export function createFilesMiddleware(storage) {
  let ready = null;

  return async (req, res, next) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    if (url.pathname !== BASE && !url.pathname.startsWith(`${BASE}/`)) return next();

    try {
      // Chưa có xác thực phía máy chủ nên chỉ nhận kết nối từ chính máy này.
      if (!/^(::1|127\.|::ffff:127\.)/.test(req.socket.remoteAddress ?? '')) {
        throw new StorageError(403, 'LOCAL_ONLY', 'Kho tệp chỉ nhận kết nối từ máy đang chạy ứng dụng.');
      }
      const reading = req.method === 'GET' || req.method === 'HEAD';
      // Header tùy chỉnh buộc trình duyệt preflight, chặn trang khác gửi lệnh ghi/xóa.
      if (!reading && req.headers['x-uth-files'] !== '1') {
        throw new StorageError(403, 'MISSING_CLIENT_HEADER', 'Yêu cầu không hợp lệ.');
      }
      ready ??= storage.init().catch((error) => {
        ready = null;
        throw error;
      });
      await ready;

      const route = url.pathname.slice(BASE.length);
      const match = /^\/([0-9a-f-]{36})(\/content)?$/.exec(route);

      // Nội dung mở bằng <img>/<video> nên không gửi được header; id ngẫu nhiên đóng vai trò khóa truy cập.
      if (match?.[2] && reading) {
        return await sendContent(req, res, storage, match[1], url.searchParams.has('download'));
      }
      // Tách danh sách theo tài khoản. Đây KHÔNG phải xác thực: header do client tự khai.
      const ownerId = decodeHeader(req.headers['x-owner-id']);
      if (!ownerId) throw new StorageError(400, 'MISSING_OWNER', 'Thiếu thông tin tài khoản.');

      if (route === '' && req.method === 'GET') {
        return sendJson(res, 200, await storage.list(ownerId));
      }
      if (route === '' && req.method === 'POST') {
        return sendJson(res, 201, await storage.save(req, ownerId, {
          name: decodeHeader(req.headers['x-file-name']),
          mimeType: String(req.headers['content-type'] ?? '').split(';')[0].trim(),
          conversationId: decodeHeader(req.headers['x-conversation-id']),
          messageId: decodeHeader(req.headers['x-message-id']),
        }));
      }
      if (route === '/delete' && req.method === 'POST') {
        const { ids, keepPinned } = await readJson(req);
        if (!Array.isArray(ids) || !ids.every((id) => typeof id === 'string')) {
          throw new StorageError(400, 'INVALID_IDS', 'Danh sách tệp không hợp lệ.');
        }
        return sendJson(res, 200, await storage.remove(ownerId, ids, { keepPinned: keepPinned === true }));
      }
      if (match && !match[2] && req.method === 'PATCH') {
        const { pinned } = await readJson(req);
        if (typeof pinned !== 'boolean') {
          throw new StorageError(400, 'INVALID_PINNED', 'Trạng thái ghim không hợp lệ.');
        }
        return sendJson(res, 200, await storage.setPinned(ownerId, match[1], pinned));
      }
      throw new StorageError(404, 'NOT_FOUND', 'Không tìm thấy tài nguyên.');
    } catch (error) {
      if (res.headersSent || res.destroyed) return res.destroy();
      const known = error instanceof StorageError;
      if (!known) console.error('[uth-files]', error);
      sendJson(res, known ? error.status : 500, {
        code: known ? error.code : 'STORAGE_ERROR',
        message: known ? error.message : 'Kho tệp gặp lỗi khi đọc hoặc ghi ổ cứng.',
      });
    }
  };
}

/** Gắn kho tệp cục bộ vào `vite dev` và `vite preview`. */
export function fileStoragePlugin() {
  const middleware = createFilesMiddleware(createFileStorage(STORAGE_DIR));
  return {
    name: 'uth-file-storage',
    configureServer(server) {
      server.middlewares.use(middleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware);
    },
  };
}
