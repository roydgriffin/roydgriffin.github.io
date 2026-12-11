// @ts-check
import { defineConfig } from 'astro/config';
import react from '@astrojs/react';

// GitHub Pages:
//  - user site  (<user>.github.io)        -> BASE_PATH unset ("/")
//  - project site (<user>.github.io/repo) -> BASE_PATH=/repo
export default defineConfig({
  site: process.env.SITE_URL || 'https://example.github.io',
  base: process.env.BASE_PATH || '/',
  trailingSlash: 'ignore',
  integrations: [react()],
  image: {
    responsiveStyles: false,
  },
  devToolbar: { enabled: false },
});
