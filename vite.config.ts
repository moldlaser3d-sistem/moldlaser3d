import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    port: 5173,
    // Em desenvolvimento, a API roda em separado (npm run dev:server).
    proxy: {
      '/api': { target: process.env.SIGMOL_API_URL ?? 'http://127.0.0.1:3210', changeOrigin: true },
    },
  },
  build: {
    // O chunk da cena 3D (three.js) é carregado sob demanda; o aviso padrão de 500 kB não se aplica.
    chunkSizeWarningLimit: 1100,
  },
});
