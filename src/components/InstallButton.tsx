import { useEffect, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { CloseIcon, DownloadIcon, IosShareIcon } from './Icons';
import { registerModal } from '../lib/modalRegistry';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

// The browser offers its install prompt once per visit. Keep it at module level
// so an offer that arrives before the button first renders is not lost.
let deferredPrompt: BeforeInstallPromptEvent | null = null;
const promptListeners = new Set<() => void>();

function setDeferredPrompt(next: BeforeInstallPromptEvent | null) {
  deferredPrompt = next;
  promptListeners.forEach((listener) => listener());
}

function subscribePrompt(listener: () => void) {
  promptListeners.add(listener);
  return () => {
    promptListeners.delete(listener);
  };
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (event) => {
    // Hide the browser's own banner; the app shows its own button instead.
    event.preventDefault();
    setDeferredPrompt(event as BeforeInstallPromptEvent);
  });
  window.addEventListener('appinstalled', () => setDeferredPrompt(null));
}

/** True when the app was opened from the home screen or as an installed app. */
function isStandalone(): boolean {
  const iosStandalone = (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return iosStandalone || window.matchMedia('(display-mode: standalone)').matches;
}

function isIos(): boolean {
  if (/iPad|iPhone|iPod/.test(navigator.userAgent)) return true;
  // iPadOS reports a Mac user agent, but it has a touch screen.
  return navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
}

export function InstallButton() {
  const promptEvent = useSyncExternalStore(subscribePrompt, () => deferredPrompt);
  const [standalone, setStandalone] = useState(isStandalone);
  const [showNote, setShowNote] = useState(false);
  const ios = isIos();

  useEffect(() => {
    const media = window.matchMedia('(display-mode: standalone)');
    const update = () => setStandalone(isStandalone());
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    if (!showNote) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setShowNote(false);
    };
    window.addEventListener('keydown', onKeyDown);
    const unregister = registerModal(() => setShowNote(false));
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      unregister();
    };
  }, [showNote]);

  // Opened from the home screen: the app is already installed.
  if (standalone) return null;

  // Android and other browsers show the button when the browser offers its prompt.
  // iPhone has no prompt, so the button opens a short how-to note instead.
  if (!promptEvent && !ios) return null;

  const handleClick = async () => {
    if (promptEvent && deferredPrompt === promptEvent) {
      // A saved prompt works only once. Clear it at once so a second tap cannot
      // use it again; the browser sends a new offer if it wants to ask again.
      setDeferredPrompt(null);
      try {
        await promptEvent.prompt();
        await promptEvent.userChoice;
      } catch (err) {
        console.warn(err);
        // The browser can refuse to show the prompt again.
      }
      return;
    }
    if (ios) setShowNote(true);
  };

  return (
    <>
      <button type="button" className="install-btn" onClick={() => void handleClick()}>
        <DownloadIcon size={17} />
        <span>تثبيت التطبيق</span>
      </button>
      {showNote &&
        createPortal(
          <div className="install-overlay" onClick={() => setShowNote(false)}>
            <div
              className="install-note"
              role="dialog"
              aria-modal="true"
              aria-labelledby="install-note-title"
              onClick={(event) => event.stopPropagation()}
            >
              <div className="install-note-head">
                <span className="install-note-icon" aria-hidden="true">
                  <IosShareIcon size={18} />
                </span>
                <h2 id="install-note-title">تثبيت التطبيق على الآيفون</h2>
                <button
                  type="button"
                  className="install-note-close"
                  onClick={() => setShowNote(false)}
                  aria-label="إغلاق"
                >
                  <CloseIcon size={18} />
                </button>
              </div>
              <ol className="install-steps">
                <li>اضغط زر المشاركة في المتصفح: مربع يخرج منه سهم إلى الأعلى.</li>
                <li>اختر «إضافة إلى الشاشة الرئيسية».</li>
                <li>اضغط «إضافة».</li>
              </ol>
              <button
                type="button"
                className="install-note-ok"
                onClick={() => setShowNote(false)}
                autoFocus
              >
                حسناً
              </button>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
