/**
 * Registers the SakanShare Service Worker in production builds.
 * Also guards against stale caches during local Vite HMR development.
 */
export function registerServiceWorker(): void {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;

  if (!import.meta.env.PROD) {
    // Keep local dev clean so HMR always serves fresh modules.
    void navigator.serviceWorker.getRegistrations().then((regs) => {
      for (const reg of regs) void reg.unregister();
    });
    return;
  }

  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .catch(() => {
        // Silent fail — app continues working normally online.
      });
  });
}
