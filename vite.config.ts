/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// Кэш контента (runtime-маршрут, запасной к precache) свой у каждой сборки: после выкладки новый код
// не получит JSON, закэшированный для старого. Старые кэши удаляет pruneContentCaches при запуске.
const BUILD_ID = process.env.GITHUB_SHA?.slice(0, 12) ?? Date.now().toString(36)
const CONTENT_CACHE = `content-${BUILD_ID}`

export default defineConfig({
  base: './',
  define: { __CONTENT_CACHE__: JSON.stringify(CONTENT_CACHE) },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      // иконки и манифест уже попадают в precache по globPatterns / самим плагином — без повторов
      includeManifestIcons: false,
      manifest: {
        name: 'Английский каждый день',
        short_name: 'English',
        lang: 'ru',
        display: 'standalone',
        start_url: './',
        scope: './',
        background_color: '#f1f2ee', // --bg светлой темы (заставка при запуске)
        theme_color: '#f1f2ee',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Контент тоже в precache: всё приложение работает офлайн, даже экраны, которые ещё не открывали.
        globPatterns: ['**/*.{js,css,html,png,svg}', 'content/**/*.json'],
        navigateFallback: 'index.html',
        runtimeCaching: [
          {
            urlPattern: ({ url }) => /\/content\/.+\.json$/.test(url.pathname),
            handler: 'StaleWhileRevalidate',
            options: { cacheName: CONTENT_CACHE },
          },
        ],
      },
    }),
  ],
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: './vitest.setup.ts',
    exclude: ['node_modules/**', 'dist/**', 'spike/**', 'docs/**', '.superpowers/**'],
  },
})
