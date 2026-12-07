import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { createApiMiddleware } from './api/_lib/musicApi'
import { handleIceServers } from './api/_lib/iceServers'

type Next = () => void
type ViteMiddleware = (req: IncomingMessage, res: ServerResponse, next: Next) => void
type ViteServer = { middlewares: { use: (fn: ViteMiddleware) => void } }

/** Endpoint TURN juga tersedia saat `vite dev`/`vite preview` tanpa deploy. */
function iceServersMiddleware(req: IncomingMessage, res: ServerResponse, next: Next): void {
  const pathname = (req.url || '').split('?')[0]
  if (pathname !== '/api/ice-servers') {
    next()
    return
  }
  void handleIceServers(req, res).catch(() => {
    if (!res.headersSent) {
      res.statusCode = 500
      res.setHeader('Content-Type', 'application/json; charset=utf-8')
      res.setHeader('Cache-Control', 'no-store')
      res.end(JSON.stringify({ error: 'Konfigurasi ICE tidak tersedia', code: 'ICE_SERVERS_FAILED' }))
    } else if (!res.writableEnded) {
      res.end()
    }
  })
}

const api = {
  name: 'soniv-api',
  configureServer(server: ViteServer) {
    // Endpoint ICE didaftarkan lebih dulu agar tidak ditelan handler /api/*.
    server.middlewares.use(iceServersMiddleware)
    server.middlewares.use(createApiMiddleware())
  },
  configurePreviewServer(server: ViteServer) {
    server.middlewares.use(iceServersMiddleware)
    server.middlewares.use(createApiMiddleware())
  },
}

export default defineConfig({
  plugins: [react(), tailwindcss(), api],
  server: {
    watch: {
      ignored: ['**/src-tauri/target/**', '**/target/**'],
    },
  },
  build: {
    chunkSizeWarningLimit: 1100,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined
          if (
            id.includes('node_modules/framer-motion') ||
            id.includes('node_modules/motion-dom') ||
            id.includes('node_modules/motion-utils')
          ) {
            return 'motion'
          }
          if (id.includes('node_modules/firebase') || id.includes('node_modules/@firebase')) {
            return 'firebase'
          }
          if (id.includes('node_modules/react-router')) return 'router'
          if (
            id.includes('node_modules/react') ||
            id.includes('node_modules/scheduler')
          ) {
            return 'react'
          }
          if (id.includes('node_modules/zustand')) return 'state'
          if (id.includes('node_modules/lucide-react')) return 'icons'
          return undefined
        },
      },
    },
  },
})
