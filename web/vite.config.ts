import { createLogger, defineConfig, loadEnv, type ProxyOptions } from 'vite';
import react from '@vitejs/plugin-react';

const HTTPS_URL_PATTERN = /^https:\/\/[^\s/?#]+(?:\/[^\s?#]*)?$/i;

function resolveBackendUrl(mode: string): string | undefined {
  const logger = createLogger();
  const env = loadEnv(mode, '.', '');
  const raw = env.BACKEND_URL?.trim();

  if (!raw) {
    logger.warn(
      '[uth-chat] Chưa cấu hình BACKEND_URL trong web/.env. Dev server vẫn chạy với dữ liệu mẫu (không bật proxy API/WS).',
    );
    return undefined;
  }

  if (!HTTPS_URL_PATTERN.test(raw)) {
    logger.warn(
      '[uth-chat] BACKEND_URL trong web/.env phải là URL HTTPS hợp lệ (https://...). Đang bỏ qua proxy và chạy với dữ liệu mẫu.',
    );
    return undefined;
  }

  return raw.replace(/\/+$/, '');
}

function createDevProxy(target: string): Record<string, ProxyOptions> {
  return {
    '/api': {
      target,
      changeOrigin: true,
      secure: true,
    },
    '/actuator': {
      target,
      changeOrigin: true,
      secure: true,
    },
    '/ws': {
      target,
      changeOrigin: true,
      secure: true,
      ws: true,
    },
  };
}

export default defineConfig(({ command, mode }) => {
  const backendUrl = command === 'serve' ? resolveBackendUrl(mode) : undefined;

  return {
    plugins: [react()],
    server: {
      port: 5173,
      strictPort: true,
      ...(backendUrl ? { proxy: createDevProxy(backendUrl) } : {}),
    },
  };
});
