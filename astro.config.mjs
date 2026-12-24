import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://www.mayonezu332.com',
  output: 'static',
  trailingSlash: 'always',
  devToolbar: { enabled: false },
  vite: { build: { chunkSizeWarningLimit: 1000 } }, // Three.js 本身就有 700 多 KB
});
