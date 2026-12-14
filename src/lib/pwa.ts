import { registerSW } from 'virtual:pwa-register';
import { withBase } from './paths';

const CHECK_INTERVAL_MS = 60_000;
const MIN_GAP_MS = 5_000;

type CheckResult = 'current' | 'pending' | 'ready' | 'error';
let registration: ServiceWorkerRegistration | undefined;
let updateSW: ReturnType<typeof registerSW>;
let onActivated: (() => void) | undefined;
let ready = false;
let lastCheck = 0;
let inFlight: Promise<CheckResult> | undefined;
const listeners = new Set<() => void>();

export function subscribeUpdate(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function isUpdateReady() {
  return ready;
}

function markReady() {
  ready = true;
  for (const listener of listeners) listener();
}

export async function applyUpdate() {
  // Another tab may already have activated the waiting worker.
  if (!registration?.waiting) {
    window.location.reload();
    return;
  }
  try {
    await new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(() => reject(new Error('Activation timed out')), 15_000);
      onActivated = () => {
        window.clearTimeout(timer);
        resolve();
      };
      void updateSW(true).catch(reject);
    });
    window.location.reload();
  } finally {
    onActivated = undefined;
  }
}

async function fetchVersion(): Promise<string | undefined> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(withBase('version.json'), { cache: 'no-store', signal: controller.signal });
    if (!response.ok) return;
    const data = await response.json();
    if (typeof data.version === 'string' && data.version) return data.version;
  } catch {
    // Still check the worker when version metadata is unavailable.
  } finally {
    window.clearTimeout(timeout);
  }
}

async function check(force: boolean): Promise<CheckResult> {
  const version = await fetchVersion();
  const changed = !!version && version !== __BUILD_ID__;
  if (registration?.waiting) markReady();
  if (ready) return 'ready';
  if (registration && !registration.installing && (force || changed || !version)) {
    try {
      await registration.update();
    } catch {
      return 'error';
    }
  }
  if (registration?.waiting) markReady();
  if (ready) return 'ready';
  if (!version) return 'error';
  if (changed && (!('serviceWorker' in navigator) || !import.meta.env.PROD)) {
    markReady();
    return 'ready';
  }
  if (changed && !registration) return 'error';
  if (changed || (registration?.active && registration.installing)) return 'pending';
  return 'current';
}

export function checkForUpdates(force = true): Promise<CheckResult> {
  if (ready) return Promise.resolve('ready');
  if (inFlight) return inFlight;
  lastCheck = Date.now();
  inFlight = check(force).finally(() => { inFlight = undefined; });
  return inFlight;
}

export function initPwa(): void {
  const autoCheck = (force = true) => {
    if (document.hidden || Date.now() - lastCheck < MIN_GAP_MS) return;
    void checkForUpdates(force);
  };
  updateSW = registerSW({
    immediate: true,
    onNeedRefresh: markReady,
    onNeedReload() {
      // An update accepted in another tab must never reload a ride in this tab.
      if (onActivated) onActivated();
      else markReady();
    },
    onRegisterError: () => autoCheck(),
    onRegisteredSW(_url, reg) {
      registration = reg;
      if (reg?.waiting) markReady();
      autoCheck();
    }
  });
  if (!('serviceWorker' in navigator) || !import.meta.env.PROD) autoCheck();
  document.addEventListener('visibilitychange', () => autoCheck());
  window.addEventListener('focus', () => autoCheck());
  window.addEventListener('online', () => {
    if (!document.hidden) void checkForUpdates();
  });
  window.setInterval(() => autoCheck(false), CHECK_INTERVAL_MS);
}
