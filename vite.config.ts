import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { createApiMiddleware } from './api/_lib/musicApi'

const api = {
  name: 'soniv-api',
  configureServer(server: { middlewares: { use: (fn: ReturnType<typeof createApiMiddleware>) => void } }) {
    server.middlewares.use(createApiMiddleware())
  },
  configurePreviewServer(server: { middlewares: { use: (fn: ReturnType<typeof createApiMiddleware>) => void } }) {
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
