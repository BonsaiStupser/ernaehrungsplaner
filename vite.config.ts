import react from '@vitejs/plugin-react';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

/** Erzeugt beim Build dist/sw.js aus pwa/sw.js mit allen Dateien des Bundles (offline ab der Installation). */
function serviceWorker(): Plugin {
  return {
    name: 'service-worker',
    apply: 'build',
    generateBundle(_options, bundle) {
      const files = Object.keys(bundle)
        // Schriften nur in den Varianten für Deutsch (latin, latin-ext)
        .filter((f) => !f.endsWith('.map') && f !== 'index.html' && !/-(cyrillic|greek|vietnamese)/.test(f))
        .sort();
      const version = createHash('sha256').update(files.join('\n')).digest('hex').slice(0, 12);
      const source = readFileSync(new URL('./pwa/sw.js', import.meta.url), 'utf8')
        .replace('__VERSION__', version)
        .replace('__FILES__', JSON.stringify(files));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    },
  };
}

// Relative Pfade, damit der Build aus jedem beliebigen Ordner heraus funktioniert (z. B. GitHub Pages).
export default defineConfig({
  base: './',
  plugins: [react(), serviceWorker()],
  build: {
    // Die Nährwertdatenbank ist bewusst Teil des Bundles (offline nutzbar)
    chunkSizeWarningLimit: 800,
  },
  test: {
    environment: 'node',
    setupFiles: ['./src/test-setup.ts'],
  },
});
