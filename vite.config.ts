import { fileURLToPath } from 'node:url'

import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const webRoot = fileURLToPath(new URL('./src/web', import.meta.url))

export default defineConfig({
  root: webRoot,
  plugins: [react()],
  resolve: { alias: { '#': fileURLToPath(new URL('./src', import.meta.url)) } },
  build: {
    outDir: fileURLToPath(new URL('./dist', import.meta.url)),
    emptyOutDir: true,
    rollupOptions: {
      input: {
        landing: `${webRoot}/index.html`,
        issuer: `${webRoot}/emitir/index.html`,
      },
    },
  },
  server: { proxy: { '/api': 'http://localhost:3000' } },
})
