import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  // Relative asset paths so the build works from any static host or sub-folder.
  base: './',
  server: {
    port: 5190,
    strictPort: true,
    // The API server (npm run server) listens on 5191.
    // The Host header must stay the browser's own: the server compares it with Origin (CSRF protection).
    proxy: {
      '/api': { target: 'http://127.0.0.1:5191', changeOrigin: false },
      '/ws': { target: 'ws://127.0.0.1:5191', ws: true, changeOrigin: false },
    },
  },
  preview: { port: 5190, strictPort: true },
})
