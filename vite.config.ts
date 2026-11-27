import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
const speech = { '/speech': { target: 'http://127.0.0.1:8765', changeOrigin: true } }
export default defineConfig({ plugins: [react()], server: { proxy: speech }, preview: { proxy: speech }, test: { environment: 'node' } })
