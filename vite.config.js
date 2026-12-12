import { defineConfig } from 'vite';
import { resolve } from 'node:path';

// Base relativa: o mesmo dist/ funciona em lucasdoreac.github.io/<repo>/ e na raiz.
// Exceção: o GitHub Pages serve o 404.html em qualquer profundidade (/hako-3d/a/b/c), onde
// caminho relativo quebra. Por isso o 404 recebe um <base> com o caminho do site.
// O workflow passa PAGES_BASE (saída base_path do configure-pages); sem ele, vale /hako-3d/.
const baseDoSite = `${(process.env.PAGES_BASE ?? '/hako-3d').replace(/\/$/, '')}/`;

export default defineConfig({
  base: './',
  plugins: [{
    name: 'base-do-404',
    transformIndexHtml: {
      order: 'post',
      handler: (html, ctx) => (ctx.filename.endsWith('404.html') ? html.replace('<head>', `<head>\n  <base href="${baseDoSite}">`) : html),
    },
  }],
  build: {
    target: 'es2022',
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 800, // three.js + postprocessing + Lenis num pedaço só, baixado sob demanda
    rollupOptions: {
      input: { index: resolve(import.meta.dirname, 'index.html'), 404: resolve(import.meta.dirname, '404.html') },
    },
  },
});
