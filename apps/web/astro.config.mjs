import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

export default defineConfig({
  site: 'https://plaintech.co.ke',
  integrations: [sitemap()],
  output: 'static',
  vite: {
    server: {
      proxy: { '/api': 'http://localhost:4000' },
    },
  },
});