import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// L'adresse suit le nom du dépôt : le renommer sur GitHub suffit.
const site = process.env.GITHUB_REPOSITORY?.split('/')[1] ?? 'tartil';

export default defineConfig(({ command }) => ({
  base: command === 'build' ? `/${site}/` : '/',
  worker: { format: 'es' },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Tartîl, tajwid et voix',
        short_name: 'Tartîl',
        description: 'Corrigez votre tajwid et embellissez votre voix (Hafs)',
        lang: 'fr',
        theme_color: '#24366f',
        background_color: '#f7f7f5',
        display: 'standalone',
        orientation: 'portrait',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png}'],
        runtimeCaching: [
          // L'écoute mot à mot pèse environ 40 Mo : gardée après le premier usage, jamais téléchargée d'avance.
          {
            urlPattern: /\.(?:onnx|wasm)$/,
            handler: 'CacheFirst',
            options: { cacheName: 'tartil-ecoute', expiration: { maxEntries: 4 }, cacheableResponse: { statuses: [200] } },
          },
          {
            urlPattern: /^https:\/\/fonts\.(?:googleapis|gstatic)\.com\//,
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'tartil-polices', cacheableResponse: { statuses: [0, 200] } },
          },
        ],
      },
    }),
  ],
}));
