import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vite';

/** Compila o servidor (server/main.ts) em dist-server/main.js para rodar com `node`. */
export default defineConfig({
  publicDir: false,
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    ssr: 'server/main.ts',
    outDir: 'dist-server',
    emptyOutDir: true,
    target: 'node20',
    sourcemap: true,
  },
});
