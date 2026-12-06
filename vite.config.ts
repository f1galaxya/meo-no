import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  root: 'client',
  plugins: [react()],
  build: {
    outDir: '../dist',
    emptyOutDir: true,
    // Three.js core alone is ~600 kB minified (148 kB gzip); all app chunks remain < 261 kB.
    chunkSizeWarningLimit: 650,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'vendor-three',
              test: /node_modules[\\/]three/,
              priority: 30,
            },
            {
              name: 'vendor-react',
              test: /node_modules[\\/](react|react-dom|scheduler|socket\.io-client|engine\.io-client)/,
              priority: 25,
            },
            {
              name: 'env-worlds',
              test: /client[\\/]stage3d[\\/]envWorlds[\\/]/,
              priority: 22,
            },
            {
              name: 'scenic-worlds',
              test: /client[\\/]stage3d[\\/](worlds[\\/]|lavenderSky|scenic)/,
              priority: 20,
            },
            {
              name: 'card-data',
              test: /shared[\\/](cards|cardRoles)/,
              priority: 15,
            },
          ],
        },
      },
    },
  },
  server: {
    host: true,
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
      },
      '/socket.io': {
        target: 'http://localhost:3000',
        ws: true,
      },
    },
  },
});
