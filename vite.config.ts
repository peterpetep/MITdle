import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  base: process.env.VITE_BASE ?? '/mitdle/',
  plugins: [react(), tailwindcss()],
  test: { include: ['tests/**/*.test.ts', 'src/**/*.test.ts', 'badges/**/*.test.ts'] },
} as any);
