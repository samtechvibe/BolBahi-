import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base './' keeps asset paths relative, so the same build works from
// Docker/nginx, GitHub Pages sub-paths and any other static host.
export default defineConfig({
  base: './',
  plugins: [react()],
  server: { host: true, port: 5173 },
});
