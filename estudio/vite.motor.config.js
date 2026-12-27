// Empacota o motor do CAO para montar em outra página (site). Uso: MOTOR_DIR=<pasta> npx vite build -c estudio/vite.motor.config.js
import { defineConfig } from 'vite';
import { resolve } from 'node:path';
import { cpSync, mkdirSync } from 'node:fs';

const saida = resolve(process.env.MOTOR_DIR ?? 'dist-motor');
export default defineConfig({
  root: resolve(import.meta.dirname, '..'),
  base: './',
  publicDir: false,
  worker: { format: 'es' },
  build: {
    target: 'es2022', outDir: saida, emptyOutDir: true, chunkSizeWarningLimit: 900,
    lib: { entry: resolve(import.meta.dirname, 'src/apresentador.js'), formats: ['es'], fileName: () => 'cao-motor.js' },
  },
  plugins: [{
    name: 'arte-do-motor',
    closeBundle() {
      mkdirSync(resolve(saida, 'arte'), { recursive: true });
      for (const f of ['cao.json', 'cao-1024.webp', 'crt-pictogramas.json']) cpSync(resolve(import.meta.dirname, '../public/arte', f), resolve(saida, 'arte', f));
    },
  }],
});
