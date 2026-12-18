import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    globals: false,
    css: false,
    env: {
      // Golden vectors shared with the Python tests live at the repo root.
      TEST_VECTORS_DIR: fileURLToPath(new URL('../../../test-vectors', import.meta.url)),
    },
  },
})
