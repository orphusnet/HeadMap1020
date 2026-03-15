import { defineConfig } from 'vite'
import basicSsl from '@vitejs/plugin-basic-ssl'

// HTTPS required for camera access on mobile over LAN
export default defineConfig({
  plugins: [basicSsl()],
  server: {
    host: true,
    port: 5174,
  },
})
