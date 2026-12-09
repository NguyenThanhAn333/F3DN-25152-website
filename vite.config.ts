import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const apiPort = process.env.API_PORT || '3001';

const devProxy = {
  '/api': {
    target: `http://127.0.0.1:${apiPort}`,
    changeOrigin: true,
  },
};

export default defineConfig(({ command }) => ({
  base: './',
  plugins: [react(), tailwindcss()],
  server: {
    proxy: devProxy,
  },
  preview: {
    proxy: devProxy,
  },
  esbuild:
    command === 'build'
      ? {
          drop: ['debugger'],
          pure: ['console.debug', 'console.log'],
        }
      : undefined,
  build: {
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/react') || id.includes('node_modules/react-dom')) {
            return 'vendor-react';
          }
          if (id.includes('node_modules/motion') || id.includes('node_modules/lenis')) {
            return 'vendor-motion';
          }
          return undefined;
        },
      },
    },
  },
}));
