import { AppApiError } from './errors';

export const API_PREFIX = '/api/v1';
export const REQUEST_TIMEOUT_MS = 15_000;

const HTTPS_ORIGIN_PATTERN = /^https:\/\/[^/\s?#]+$/;
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '0.0.0.0', '[::1]', '::1']);

function extractHostname(httpsOrigin: string): string {
  const hostAndPort = httpsOrigin.slice('https://'.length);
  if (hostAndPort.startsWith('[')) {
    const closeIdx = hostAndPort.indexOf(']');
    return closeIdx === -1 ? hostAndPort.toLowerCase() : hostAndPort.slice(0, closeIdx + 1).toLowerCase();
  }
  return hostAndPort.split(':')[0].toLowerCase();
}

export function getApiBaseUrl(): string {
  const raw = process.env.EXPO_PUBLIC_API_BASE_URL?.trim();
  if (!raw) {
    throw new AppApiError({
      kind: 'config',
      message: 'Chưa cấu hình EXPO_PUBLIC_API_BASE_URL trong file .env.',
    });
  }

  const normalized = raw.replace(/\/+$/, '');
  if (!HTTPS_ORIGIN_PATTERN.test(normalized)) {
    throw new AppApiError({
      kind: 'config',
      message: 'Địa chỉ Backend phải là HTTPS origin hợp lệ (không kèm đường dẫn /api/v1).',
    });
  }

  const host = extractHostname(normalized);
  if (LOCAL_HOSTS.has(host)) {
    throw new AppApiError({
      kind: 'config',
      message: 'Mobile không dùng localhost; vui lòng điền link HTTPS do Backend cung cấp.',
    });
  }

  return normalized;
}