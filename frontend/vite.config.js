import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  server: { port: 5184, strictPort: true },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      devOptions: {
        enabled: true,
        type: 'module',
        navigateFallback: 'index.html',
      },
      includeAssets: ['apple-touch-icon.png'],
      manifest: {
        name: 'Al Qiyamah Gold — Billing',
        short_name: 'AQ Gold',
        description: 'Old Gold Purchase Billing — Al Qiyamah Gold Private Limited',
        theme_color: '#E6096F',
        background_color: '#ffffff',
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
        ],
      },
      workbox: {
        // Never cache API calls in the SW itself — the app's own IndexedDB queue
        // (src/offline) is the source of truth for offline billing data; the SW
        // only needs to keep the app shell available offline.
        navigateFallback: '/index.html',
        navigateFallbackAllowlist: [/^\/.*/],
        navigateFallbackDenylist: [/^\/api\//],
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname.startsWith('/api/'),
            handler: 'NetworkOnly',
          },
          {
            urlPattern: ({ url, request }) =>
              request.method === 'GET' &&
              url.origin === self.location.origin &&
              !url.pathname.startsWith('/api/'),
            handler: 'NetworkFirst',
            options: {
              cacheName: 'aqg-app-runtime',
              networkTimeoutSeconds: 3,
            },
          },
        ],
      },
    }),
  ],
})
