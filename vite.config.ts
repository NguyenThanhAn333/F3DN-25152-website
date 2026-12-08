import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const pollinationsProxy = {
  '/api/pollinations': {
    target: 'https://text.pollinations.ai',
    changeOrigin: true,
    rewrite: (path: string) => path.replace(/^\/api\/pollinations/, '/openai'),
    headers: {
      Origin: 'https://f3dn25152.github.io',
    },
  },
};

export default defineConfig(({ command }) => ({
  base: './',
  plugins: [react(), tailwindcss()],
  server: {
    proxy: pollinationsProxy,
  },
  preview: {
    proxy: pollinationsProxy,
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
