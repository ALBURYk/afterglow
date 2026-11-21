/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import { devApi } from './dev/devApi.ts'

export default defineConfig(({ mode }) => {
  // expose server-side keys from .env to the dev API handlers (never to the client bundle)
  Object.assign(process.env, loadEnv(mode, process.cwd(), ''))
  return {
    plugins: [react(), tailwindcss(), devApi()],
    test: { environment: 'node', include: ['src/**/*.test.ts'] },
  }
})
