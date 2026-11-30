import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

const api = { '/score': 'http://localhost:8000', '/healthz': 'http://localhost:8000' }

export default defineConfig({
  server: { proxy: api, fs: { allow: ['..'] } }, // content/items.json lives beside frontend/
  preview: { proxy: api },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg'],
      workbox: {
        // prompts and pictures are precached so practice screens work with no network
        globPatterns: ['**/*.{js,css,html,svg,opus}'],
        navigateFallbackDenylist: [/^\/score/, /^\/healthz/],
      },
      manifest: {
        name: 'Abhyas',
        short_name: 'Abhyas',
        lang: 'hi',
        display: 'standalone',
        orientation: 'portrait',
        theme_color: '#14532d',
        background_color: '#fbfaf5',
        icons: [{ src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }],
      },
    }),
  ],
})
