import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '^/api/health(?:\\?.*)?$': {
        target: 'http://localhost:8080',
        changeOrigin: true,
      },
      '^/api/auth/session(?:\\?.*)?$': {
        target: 'http://localhost:8080',
        changeOrigin: true,
      },
      '^/api/engine/settings(?:\\?.*)?$': {
        target: 'http://localhost:8080',
        changeOrigin: true,
      },
      '^/api/garmin/status(?:\\?.*)?$': {
        target: 'http://localhost:8080',
        changeOrigin: true,
      },
      '^/api/garmin/connection(?:\\?.*)?$': {
        target: 'http://localhost:8080',
        changeOrigin: true,
      },
      '^/api/garmin/runs(?:\\?.*)?$': {
        target: 'http://localhost:8080',
        changeOrigin: true,
      },
      '/api': {
        target: 'http://localhost:4000',
        changeOrigin: true,
      },
    },
  },
})
