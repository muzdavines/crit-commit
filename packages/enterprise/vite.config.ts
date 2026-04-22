import { defineConfig } from 'vite';
import { resolve } from 'path';
import { enterpriseApiPlugin } from './src/server/vite-api-plugin.js';

export default defineConfig({
  root: 'src/web',
  plugins: [enterpriseApiPlugin()],
  server: {
    port: 1701,
    open: '/main.html',
  },
  build: {
    outDir: '../../dist/web',
    emptyOutDir: true,
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'src/web/main.html'),
        game: resolve(__dirname, 'src/web/game.html'),
      },
    },
  },
});
