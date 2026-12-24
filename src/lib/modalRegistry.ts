// Simple modal registry so the Android back button can close any open modal.
// Modals register a close callback on mount and unregister on unmount.

const openModals = new Set<() => void>();

export function registerModal(close: () => void): () => void {
  openModals.add(close);
  return () => {
    openModals.delete(close);
  };
}

export function closeTopModal(): boolean {
  if (openModals.size === 0) return false;
  // Close the most recently registered modal.
  const last = [...openModals].pop();
  if (last) {
    last();
    return true;
  }
  return false;
}

export function hasOpenModal(): boolean {
  return openModals.size > 0;
}
