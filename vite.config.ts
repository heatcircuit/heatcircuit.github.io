/// <reference types="vitest/config" />
import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Bindet die Besucherstatistik (Umami, cookielos) nur ein, wenn beim Build
 * eine Website-ID gesetzt ist (GitHub-Variable UMAMI_WEBSITE_ID →
 * VITE_UMAMI_WEBSITE_ID). Lokal und ohne ID wird nichts geladen.
 * `data-domains` sorgt zusätzlich dafür, dass nur die veröffentlichte Seite zählt.
 */
function analytics(websiteId: string | undefined, domain: string | undefined): Plugin {
  return {
    name: 'heatcircuit-analytics',
    transformIndexHtml() {
      if (!websiteId) return [];
      return [
        {
          tag: 'script',
          attrs: {
            defer: true,
            src: 'https://cloud.umami.is/script.js',
            'data-website-id': websiteId,
            'data-do-not-track': 'true',
            ...(domain ? { 'data-domains': domain } : {}),
          },
          injectTo: 'head',
        },
      ];
    },
  };
}

// base './' damit die gebaute Seite auch unter einem Unterpfad
// (GitHub Pages: /heatcircuit/) funktioniert.
export default defineConfig(({ mode }) => {
  // loadEnv liest .env-Dateien und gleichnamige Umgebungsvariablen (VITE_…)
  const env = loadEnv(mode, '.', 'VITE_');
  return {
    base: './',
    plugins: [react(), analytics(env.VITE_UMAMI_WEBSITE_ID || undefined, env.VITE_SITE_DOMAIN || undefined)],
    test: {
      include: ['tests/**/*.test.ts'],
      environment: 'node',
    },
  };
});
