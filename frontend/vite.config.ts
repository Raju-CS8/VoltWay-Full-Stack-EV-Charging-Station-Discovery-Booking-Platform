import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), '')

  if (command === 'serve' && !env.API_PROXY_TARGET) {
    throw new Error('API_PROXY_TARGET is missing from frontend/.env')
  }

  return {
    plugins: [react(), tailwindcss()],
    server: {
      // Must match FRONTEND_ORIGIN in the backend settings.
      port: 5173,
      strictPort: true,
      // The browser sees one origin, so the refresh cookie works.
      proxy: {
        '/api': { target: env.API_PROXY_TARGET, changeOrigin: true, ws: true },
      },
    },
  }
})
