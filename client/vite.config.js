import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In development the Express API runs on :4000; Vite forwards API and media requests to it.
const apiTarget = process.env.VITE_API_PROXY || 'http://localhost:4000';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': apiTarget,
      '/media': apiTarget,
    },
  },
});
