import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// L'adresse suit le nom du dépôt : le renommer sur GitHub suffit.
const site = process.env.GITHUB_REPOSITORY?.split('/')[1] ?? 'zayyin-ai';
// GitHub Pages publie sous /<nom du dépôt>/ ; Cloudflare publie à la racine de son adresse.
// WORKERS_CI est posée par Cloudflare pendant son build ; BASE_PATH permet de forcer un chemin à la main.
const published = process.env.BASE_PATH ?? (process.env.WORKERS_CI ? '/' : `/${site}/`);

export default defineConfig(({ command }) => ({
  base: command === 'build' ? published : '/',
  worker: { format: 'es' },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Zayyin AI, tajwid et voix',
        short_name: 'Zayyin AI',
        description: 'Corrigez votre tajwid et embellissez votre voix (Hafs)',
        lang: 'fr',
        theme_color: '#17317a',
        background_color: '#17317a',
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
          // L'écoute mot à mot pèse environ 40 Mo : l'app la télécharge dès qu'on ouvre le Coran, puis la garde.
          {
            urlPattern: /\.(?:onnx|wasm)$/,
            handler: 'CacheFirst',
            options: { cacheName: 'zayyin-ecoute', expiration: { maxEntries: 10 }, cacheableResponse: { statuses: [200] } },
          },
          // L'écriture du mushaf : une police par page, gardée dès qu'on l'a ouverte.
          {
            urlPattern: /\/assets\/[^/]+\.woff2?$/,
            handler: 'CacheFirst',
            options: { cacheName: 'zayyin-mushaf', expiration: { maxEntries: 700 }, cacheableResponse: { statuses: [200] } },
          },
          // Les couvertures du livre : gardées dès qu'on les a vues.
          {
            urlPattern: /\/assets\/[^/]+\.webp$/,
            handler: 'CacheFirst',
            options: { cacheName: 'zayyin-couvertures', expiration: { maxEntries: 60 }, cacheableResponse: { statuses: [200] } },
          },
          // Le texte et la prononciation d'une sourate sont gardés dès qu'on l'ouvre, et l'index qui retrouve l'endroit récité.
          {
            urlPattern: /\/assets\/(?:(?:\d+|similar)-[^/]+\.json|search-[^/]+\.txt)$/,
            handler: 'CacheFirst',
            options: { cacheName: 'zayyin-sourates', expiration: { maxEntries: 420 }, cacheableResponse: { statuses: [200] } },
          },
          {
            urlPattern: /^https:\/\/fonts\.(?:googleapis|gstatic)\.com\//,
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'zayyin-polices', cacheableResponse: { statuses: [0, 200] } },
          },
        ],
      },
    }),
  ],
}));
