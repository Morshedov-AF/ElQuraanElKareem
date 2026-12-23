import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { applyNightMode, loadNightMode } from './lib/storage';
import { initPrayerSettings } from './lib/prayerSettings';
import './fonts.css';
import './styles.css';

// Remove any service worker left by older versions and clear its cached app shell.
if ('serviceWorker' in navigator) {
  void navigator.serviceWorker.getRegistrations().then((registrations) => {
    registrations.forEach((registration) => {
      void registration.unregister();
    });
  });
}
if ('caches' in window) {
  void caches.keys().then((keys) => {
    keys.forEach((key) => {
      // Keep offline audio caches (sakina-audio-*); drop the old app-shell caches.
      if (key.startsWith('sakina-') && !key.startsWith('sakina-audio-')) void caches.delete(key);
    });
  });
}

// Apply the saved theme before the first paint so night readers see no light flash.
applyNightMode(loadNightMode());

// Load saved prayer settings before the first render so the prayer pages show real values.
void initPrayerSettings().finally(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
});

