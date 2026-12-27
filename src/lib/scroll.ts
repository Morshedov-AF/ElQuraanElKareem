export function afterRender(callback: () => void): void {
  window.requestAnimationFrame(() => window.requestAnimationFrame(callback));
}
