import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: {
    manifest: true,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/react') || id.includes('node_modules/react-dom')) return 'react-vendor';
          if (id.includes('src/lib/corpus')) return 'corpus';
          if (id.includes('src/sections/TafsirSection')) return 'tafsir';
          if (id.includes('src/sections/MiscSection')) return 'misc';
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
  },
  preview: {
    host: '0.0.0.0',
    port: 3000,
    // The preview runs behind the chat's preview proxy, which sends its own host name.
    allowedHosts: true,
  },
});
