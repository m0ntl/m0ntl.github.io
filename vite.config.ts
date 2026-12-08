/// <reference types="vitest/config" />
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { pqcData } from './scripts/vite-plugin-pqc-data.ts';

const root = dirname(fileURLToPath(import.meta.url));

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, root, 'VITE_');
  // GitHub Pages user site: served from the domain root. Override for a project site.
  const base = env.VITE_BASE_PATH || process.env.VITE_BASE_PATH || '/';
  const siteUrl = env.VITE_SITE_URL || process.env.VITE_SITE_URL || 'https://m0ntl.github.io/';
  return {
    base,
    plugins: [react(), tailwindcss(), pqcData({ root, siteUrl })],
    resolve: {
      alias: { '@fontsource-files': `${root}/node_modules/@fontsource-variable` },
    },
    build: {
      target: 'es2022',
      sourcemap: false,
      chunkSizeWarningLimit: 600,
    },
    server: { port: 5173 },
    test: {
      environment: 'jsdom',
      setupFiles: ['./tests/setup.ts'],
      include: ['tests/**/*.test.{ts,tsx}'],
      css: false,
      testTimeout: 20000,
    },
  };
});
