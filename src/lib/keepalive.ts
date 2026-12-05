/**
 * Keep-alive helpers for the training screen.
 *
 * - `startTicker` runs the training clock inside a Web Worker: background tabs
 *   throttle main-thread timers, but worker timers keep running, so ERG target
 *   updates continue while the rider is on another tab.
 * - `enableScreenWakeLock` requests the Screen Wake Lock API (mobile/desktop) and
 *   re-acquires it when the page becomes visible again.
 */

interface WakeLockSentinelLike {
  released: boolean;
  release: () => Promise<void>;
  addEventListener: (type: 'release', listener: () => void) => void;
}

interface WakeLockNavigator {
  wakeLock?: {
    request: (type: 'screen') => Promise<WakeLockSentinelLike>;
  };
}

const WORKER_SOURCE = `
let timer = null;
self.onmessage = (event) => {
  const data = event.data;
  if (data && data.type === 'start') {
    if (timer !== null) clearInterval(timer);
    const interval = Math.max(50, data.interval || 250);
    timer = setInterval(() => self.postMessage({ type: 'tick', now: Date.now() }), interval);
  } else if (timer !== null) {
    clearInterval(timer);
    timer = null;
  }
};
`;

/**
 * Calls `onTick` on a fixed interval using a dedicated worker timer.
 * Returns a disposer. Falls back to `setInterval` when workers are unavailable.
 */
export function startTicker(onTick: (now: number) => void, intervalMs = 250): () => void {
  if (typeof Worker === 'undefined' || typeof Blob === 'undefined') {
    const timer = window.setInterval(() => onTick(Date.now()), intervalMs);
    return () => window.clearInterval(timer);
  }

  const url = URL.createObjectURL(new Blob([WORKER_SOURCE], { type: 'application/javascript' }));
  const worker = new Worker(url);
  let disposed = false;

  worker.onmessage = (event: MessageEvent) => {
    if (disposed) return;
    const data = event.data as { type?: string; now?: number } | null;
    if (data?.type === 'tick') onTick(data.now ?? Date.now());
  };

  worker.postMessage({ type: 'start', interval: intervalMs });

  return () => {
    disposed = true;
    try {
      worker.postMessage({ type: 'stop' });
      worker.terminate();
    } catch {
      // ignore teardown errors
    }
    URL.revokeObjectURL(url);
  };
}

/**
 * Requests a screen wake lock so the phone does not dim/lock during training.
 * Returns a disposer; safe to call on browsers without the API (reports `false`).
 */
export async function enableScreenWakeLock(
  onChange: (active: boolean) => void
): Promise<() => void> {
  const wakeLock = (navigator as Navigator & WakeLockNavigator).wakeLock;
  if (!wakeLock) {
    onChange(false);
    return () => undefined;
  }

  let disposed = false;
  let sentinel: WakeLockSentinelLike | null = null;

  const acquire = async () => {
    if (disposed) return;
    try {
      sentinel = await wakeLock.request('screen');
      if (disposed) {
        void sentinel.release().catch(() => undefined);
        return;
      }
      onChange(true);
      sentinel.addEventListener('release', () => {
        if (!disposed) onChange(false);
      });
    } catch {
      // Typically a permissions policy or "document not visible" error.
      onChange(false);
    }
  };

  const onVisibility = () => {
    if (document.visibilityState === 'visible' && (!sentinel || sentinel.released)) {
      void acquire();
    }
  };

  document.addEventListener('visibilitychange', onVisibility);
  await acquire();

  return () => {
    disposed = true;
    document.removeEventListener('visibilitychange', onVisibility);
    if (sentinel && !sentinel.released) void sentinel.release().catch(() => undefined);
    onChange(false);
  };
}
