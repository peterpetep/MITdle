import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { resolve } from 'node:path';

export default defineConfig({
  base: process.env.VITE_BASE ?? '/mitdle/',
  plugins: [react(), tailwindcss()],
  // Server mode in dev: `VITE_API_URL=/ VITE_BASE=/ npm run dev` + `npm run dev:server`.
  server: {
    proxy: {
      '/api': 'http://localhost:8080',
      '/og': 'http://localhost:8080',
    },
  },
  build: {
    rollupOptions: {
      // Daily game at /<base>/, unlimited mode at /<base>/unlimited/
      input: {
        main: resolve(__dirname, 'index.html'),
        unlimited: resolve(__dirname, 'unlimited/index.html'),
      },
    },
  },
  test: { include: ['tests/**/*.test.ts', 'src/**/*.test.ts', 'badges/**/*.test.ts', 'server/**/*.test.ts'] },
} as any);
