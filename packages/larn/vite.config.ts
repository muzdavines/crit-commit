import { defineConfig } from 'vite';
import { resolve } from 'path';
import { townApiPlugin } from './src/server/vite-town-api.js';

export default defineConfig({
  root: 'src/web',
  plugins: [townApiPlugin()],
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
