import { defineConfig } from 'vite';
import { resolve } from 'path';

export default defineConfig({
  root: 'src/web',
  build: {
    outDir: '../../dist/web',
    emptyOutDir: true,
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'src/web/index.html'),
        town: resolve(__dirname, 'src/web/town.html'),
      },
    },
  },
  server: {
    open: '/town.html',
  },
});
