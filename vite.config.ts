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
  },
  build: {
    // O chunk da cena 3D (three.js) é carregado sob demanda; o aviso padrão de 500 kB não se aplica.
    chunkSizeWarningLimit: 1100,
  },
});
