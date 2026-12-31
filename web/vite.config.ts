import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileStoragePlugin } from './server/fileStoragePlugin.mjs';

const backendTarget = process.env.VITE_BACKEND_URL || 'http://localhost:8080';
const wsTarget = backendTarget.replace(/^http/, 'ws');

export default defineConfig({
  plugins: [react(), fileStoragePlugin()],
  resolve: {
    alias: {
      '@': '/src',
    },
  },
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': {
        target: backendTarget,
        changeOrigin: true,
        secure: false,
      },
      '/ws': {
        target: wsTarget,
        ws: true,
        changeOrigin: true,
        secure: false,
      },
    },
  },
});
