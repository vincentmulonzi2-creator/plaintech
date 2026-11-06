import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

export default defineConfig({
  site: 'https://plaintechco.netlify.app',
  integrations: [sitemap()],
  output: 'static',
  vite: {
    server: {
      proxy: { '/api': 'http://localhost:4000' },
    },
  },
});