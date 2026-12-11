import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const base = process.env.BASE_PATH || '/'

// In production, proxy API calls to the Render backend
const apiTarget = process.env.VITE_API_BASE_URL || 'http://localhost:3000'

export default defineConfig({
  base,
  plugins: [react()],
  server: {
    host: true,
    port: 3002,
    proxy: process.env.NODE_ENV === 'development'
      ? { '/api': { target: apiTarget, changeOrigin: true } }
      : undefined,
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
    minify: 'esbuild',
    rollupOptions: {
      output: {
        manualChunks: {
          voter: ['src/components/VoterUI.jsx'],
          admin: ['src/components/AdminPage.jsx'],
          observer: ['src/components/ObserverDashBoard.jsx'],
          vendor: ['react', 'react-dom', 'react-router-dom', 'framer-motion', 'chart.js', 'react-chartjs-2'],
        },
      },
    },
  },
})
