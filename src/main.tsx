import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { applyNightMode, loadNightMode } from './lib/storage';
import { initPrayerSettings } from './lib/prayerSettings';
import { migrateStoragePrefix, migrateCaches } from './lib/migration';
import './fonts.css';
import './styles.css';

// Register the offline app-shell service worker in production builds.
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  const registerServiceWorker = () => {
    void navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
      // Registration is optional; the app still works online.
    });
  };
  if (document.readyState === 'complete') registerServiceWorker();
  else window.addEventListener('load', registerServiceWorker, { once: true });
}
if ('caches' in window) {
  void caches.keys().then((keys) => {
    keys.forEach((key) => {
      // Keep offline audio caches, book caches and the current app-shell cache.
      if (key.startsWith('elquraanelkareem-audio-')) return;
      if (key.startsWith('elquraanelkareem-shell-')) return;
      if (key.startsWith('elquraanelkareem-books-')) return;
      if (key.startsWith('elquraanelkareem-')) void caches.delete(key);
    });
  });
}

// Migrate old 'sakina' data before the first read.
migrateStoragePrefix();

// Apply the saved theme before the first paint so night readers see no light flash.
applyNightMode(loadNightMode());

// Migrate caches in the background; do not block the first render.
void migrateCaches();

// Load saved prayer settings before the first render so the prayer pages show real values.
void initPrayerSettings().finally(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
});

