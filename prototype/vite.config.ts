import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Port 5174 so this can run next to the real app (which uses Vite's default 5173).
export default defineConfig({
  plugins: [react()],
  server: { port: 5174 },
})
