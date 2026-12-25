import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';

export default defineConfig({
  plugins: [react()],
  base: './',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'es2022',
    chunkSizeWarningLimit: 5000,
    rollupOptions: {
      input: {
        workspace: resolve(__dirname, 'workspace.html'),
        problemset: resolve(__dirname, 'problemset.html'),
        contests: resolve(__dirname, 'contests.html'),
        profile: resolve(__dirname, 'profile.html'),
        portal: resolve(__dirname, 'portal.html'),
        settings: resolve(__dirname, 'settings/settings.html'),
        popup: resolve(__dirname, 'popup.html'),
        'folder-picker': resolve(__dirname, 'folder-picker.html'),
        'js-sandbox': resolve(__dirname, 'js-sandbox.html'),
      },
      output: {
        entryFileNames: 'assets/[name]-[hash].js',
        chunkFileNames: 'assets/[name]-[hash].js',
        assetFileNames: 'assets/[name]-[hash][extname]',
      },
    },
  },
  worker: {
    format: 'es',
  },
});
