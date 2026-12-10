import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { resolve } from 'node:path';

export default defineConfig({
  base: process.env.VITE_BASE ?? '/mitdle/',
  plugins: [react(), tailwindcss()],
  build: {
    rollupOptions: {
      // Daily game at /<base>/, unlimited mode at /<base>/unlimited/
      input: {
        main: resolve(__dirname, 'index.html'),
        unlimited: resolve(__dirname, 'unlimited/index.html'),
      },
    },
  },
  test: { include: ['tests/**/*.test.ts', 'src/**/*.test.ts', 'badges/**/*.test.ts'] },
} as any);
