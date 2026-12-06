/**
 * Service-worker registration with explicit update checks.
 *
 * The browser only re-checks /sw.js on navigation and throttles those checks
 * (roughly once per 24 h), which is why an installed PWA can stay on an old
 * build for days. We force `registration.update()` when the app becomes
 * visible/focused and every half hour, then show a prompt instead of reloading
 * automatically — a silent reload during a workout would end the ride.
 */
import { registerSW } from 'virtual:pwa-register';

type UpdateListener = (ready: boolean) => void;

const listeners = new Set<UpdateListener>();
let updateReady = false;
let applyFn: (() => Promise<void>) | null = null;

function setReady(ready: boolean) {
  updateReady = ready;
  for (const listener of listeners) listener(ready);
}

export function subscribeUpdate(listener: UpdateListener): () => void {
  listeners.add(listener);
  listener(updateReady);
  return () => {
    listeners.delete(listener);
  };
}

export function applyUpdate(): void {
  if (!applyFn) return;
  setReady(false);
  void applyFn();
}

const CHECK_INTERVAL_MS = 30 * 60 * 1000;
const MIN_GAP_MS = 60 * 1000;

export function initPwa(): void {
  let lastCheck = 0;

  const updateSW = registerSW({
    immediate: true,
    onNeedRefresh() {
      setReady(true);
    },
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return;
      const check = () => {
        const now = Date.now();
        if (now - lastCheck < MIN_GAP_MS) return;
        lastCheck = now;
        void registration.update().catch(() => {
          // Offline or throttled; the next check will retry.
        });
      };
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') check();
      });
      window.addEventListener('focus', check);
      window.setInterval(check, CHECK_INTERVAL_MS);
      window.setTimeout(check, 8000);
    }
  });

  applyFn = async () => {
    await updateSW(true);
  };
}
