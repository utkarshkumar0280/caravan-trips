import { copyFile } from 'node:fs/promises'
import { join } from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

// Served from the root by default (nginx in Docker, `pnpm dev`). Set
// BASE_PATH=/caravan-trips/ to publish under a GitHub Pages project path.
const base = process.env.BASE_PATH ?? '/'

// Where the Spring Boot API runs during `pnpm dev`.
const apiTarget = process.env.API_PROXY_TARGET ?? 'http://localhost:8080'

/**
 * GitHub Pages has no SPA fallback, but it serves 404.html for any unknown
 * path. A copy of index.html under that name lets /expenses load the app.
 */
function spaFallbackFor404(): Plugin {
  let outDir = 'dist'
  return {
    name: 'spa-fallback-404',
    apply: 'build',
    configResolved: (config) => {
      outDir = config.build.outDir
    },
    closeBundle: async () => {
      await copyFile(join(outDir, 'index.html'), join(outDir, '404.html'))
    },
  }
}

export default defineConfig({
  base,
  plugins: [
    react(),
    tailwindcss(),
    // Installable app with an offline app shell (ADR-005). Trip data lives in
    // IndexedDB, so the service worker only needs to cache the built files.
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg'],
      manifest: {
        name: 'Caravan Trips',
        short_name: 'Caravan',
        description: 'Plan a group trip, split costs and settle up, even offline.',
        theme_color: '#0f172a',
        background_color: '#0f172a',
        display: 'standalone',
        icons: [{ src: 'favicon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        navigateFallback: 'index.html',
        // API calls must always reach the server, never an old cached copy.
        navigateFallbackDenylist: [/^\/api\//],
      },
    }),
    spaFallbackFor404(),
  ],
  server: {
    proxy: { '/api': apiTarget },
  },
  preview: {
    proxy: { '/api': apiTarget },
  },
  build: {
    rollupOptions: {
      output: {
        // Keep the map and chart libraries out of the initial bundle.
        manualChunks: (id) => {
          if (id.includes('node_modules/leaflet') || id.includes('node_modules/react-leaflet')) {
            return 'map'
          }
          if (id.includes('node_modules/recharts') || id.includes('node_modules/d3-')) {
            return 'charts'
          }
        },
      },
    },
  },
})
