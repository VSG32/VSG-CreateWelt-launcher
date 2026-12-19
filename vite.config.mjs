import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; connect-src 'self'; font-src 'self' data:; object-src 'none'; base-uri 'self'; form-action 'none';";

const injectCsp = {
  name: 'vsg-inject-csp',
  apply: 'build',
  transformIndexHtml(html) {
    return html.replace('<head>', `<head>\n    <meta http-equiv="Content-Security-Policy" content="${CSP}" />`);
  }
};

export default defineConfig({
  root: path.join(__dirname, 'src', 'renderer'),
  base: './',
  publicDir: path.join(__dirname, 'src', 'renderer', 'public'),
  plugins: [react(), injectCsp],
  resolve: {
    alias: {
      '@i18n': path.join(__dirname, 'i18n'),
      '@shared': path.join(__dirname, 'src', 'shared'),
      '@changelog': path.join(__dirname, 'changelog.json')
    }
  },
  server: { port: 5173, strictPort: true, fs: { allow: [__dirname] } },
  build: {
    outDir: path.join(__dirname, 'dist', 'renderer'),
    emptyOutDir: true,
    assetsInlineLimit: 0,
    sourcemap: false
  }
});

