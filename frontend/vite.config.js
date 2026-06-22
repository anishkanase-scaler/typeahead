import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In Docker, nginx serves this build and proxies the API paths to the backend.
// For local `npm run dev`, this proxy forwards the same paths to the backend on :8080,
// so the frontend code always uses same-origin relative URLs.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/suggest': 'http://localhost:8080',
      '/search': 'http://localhost:8080',
      '/trending': 'http://localhost:8080',
      '/cache': 'http://localhost:8080',
      '/stats': 'http://localhost:8080',
      '/batch': 'http://localhost:8080',
      '/config': 'http://localhost:8080',
      '/health': 'http://localhost:8080',
    },
  },
});
