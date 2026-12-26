import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { collectOfflineAssets } from './scripts/list-offline-assets.mjs';

function offlinePrecachePlugin(): Plugin {
  return {
    name: 'offline-precache',
    apply: 'build',
    writeBundle(options) {
      if (!options.dir) return;
      writeFileSync(join(options.dir, 'offline-precache.json'), JSON.stringify(collectOfflineAssets()));
    },
  };
}

export default defineConfig({
  plugins: [react(), offlinePrecachePlugin()],
  build: {
    manifest: true,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/react') || id.includes('node_modules/react-dom')) return 'react-vendor';
          if (id.includes('src/lib/corpus')) return 'corpus';
          if (id.includes('src/sections/TafsirSection')) return 'tafsir';
          if (id.includes('src/sections/BookPanels')) return 'bookpanels';
          if (id.includes('src/sections/PrayerSection')) return 'prayer';
          return undefined;
        },
      },
    },
  },
  server: {
    host: '0.0.0.0',
    port: 3000,
    strictPort: true,
    allowedHosts: [
      'localhost',
      '127.0.0.1',
      '.agent37.app',
      '.freebuff.site',
    ],
  },
  preview: {
    host: '0.0.0.0',
    port: 3000,
    // Allowed hosts for the preview server. Restrict to known hosts instead of
    // allowing all, to prevent host-header attacks on deployed previews.
    allowedHosts: [
      'localhost',
      '127.0.0.1',
      'quran-app-i1ypl5.freebuff.site',
      'quran-app-i1ypl5-preview.freebuff.site',
      '.agent37.app',
      '.freebuff.site',
    ],
  },
});
