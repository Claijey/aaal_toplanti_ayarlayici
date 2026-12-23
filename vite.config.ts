/// <reference types="vitest" />
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';

/**
 * pdf.js'in CMap ve standart font verilerini yerel olarak `public/pdfjs/` altına kopyalar.
 * Böylece CID fontlu PDF'lerde bile Türkçe karakterler CDN'e gitmeden çözülür.
 */
function pdfjsLocalAssets(): Plugin {
  const copy = () => {
    const root = path.resolve(__dirname, 'node_modules/pdfjs-dist');
    const out = path.resolve(__dirname, 'public/pdfjs');
    for (const dir of ['cmaps', 'standard_fonts']) {
      const src = path.join(root, dir);
      const dst = path.join(out, dir);
      if (fs.existsSync(src) && !fs.existsSync(dst)) {
        fs.mkdirSync(dst, { recursive: true });
        fs.cpSync(src, dst, { recursive: true });
      }
    }
  };
  return { name: 'pdfjs-local-assets', buildStart: copy, configureServer: copy };
}

export default defineConfig({
  base: './',
  plugins: [react(), pdfjsLocalAssets()],
  build: {
    target: 'es2020',
    outDir: 'dist',
    emptyOutDir: true,
    chunkSizeWarningLimit: 2000,
    assetsInlineLimit: 0,
  },
  server: { host: '127.0.0.1', port: 5173 },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    testTimeout: 60000,
  },
});
