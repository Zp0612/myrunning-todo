import { defineConfig, Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import legacy from '@vitejs/plugin-legacy';

function stripCrossorigin(): Plugin {
  return {
    name: 'strip-crossorigin',
    enforce: 'post',
    transformIndexHtml(html) {
      return html.replace(/crossorigin/g, '');
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [
    react(),
    legacy({
      targets: ['defaults', 'not IE 11'],
      modernPolyfills: true,
    }),
    stripCrossorigin(),
  ],
  server: {
    host: '0.0.0.0',
    port: 5173,
    strictPort: true,
    allowedHosts: ['.loca.lt', 'localhost', '127.0.0.1'],
    proxy: {
      '/api': 'http://localhost:3001',
    },
  },
  build: {
    target: 'es2015',
    modulePreload: false,
  },
});
