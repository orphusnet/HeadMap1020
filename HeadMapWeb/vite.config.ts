import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import basicSsl from '@vitejs/plugin-basic-ssl'

// https://vite.dev/config/
// basicSsl is needed for camera access on mobile over LAN (HTTPS required).
// Set VITE_NO_SSL=1 to disable for local preview tooling.
export default defineConfig({
  plugins: [react(), ...(process.env.VITE_NO_SSL ? [] : [basicSsl()])],
  server: {
    host: true,
    port: 5173,
    proxy: {
      '/api/claude': {
        target: 'https://api.anthropic.com',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/claude/, '/v1/messages'),
        headers: {
          'anthropic-version': '2023-06-01',
          'anthropic-dangerous-direct-browser-access': 'true',
        },
      },
    },
  },
})
