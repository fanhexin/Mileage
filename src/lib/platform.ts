/**
 * Platform / browser capability helpers.
 *
 * Chrome on Android exposes `navigator.bluetooth`, but several Chromium shells
 * (Samsung Internet, in-app webviews, vendor browsers) either ship it behind a
 * disabled feature flag or without a working device chooser, so the API existing
 * is not enough to decide whether the trainer can be reached.
 */

export type Platform = 'ios' | 'android' | 'desktop';

export function isIOS(): boolean {
  const ua = navigator.userAgent;
  if (/iPad|iPhone|iPod/.test(ua)) return true;
  // iPadOS 13+ reports itself as a Mac; touch points give it away.
  return navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
}

export function isAndroid(): boolean {
  return /Android/i.test(navigator.userAgent);
}

export function detectPlatform(): Platform {
  if (isIOS()) return 'ios';
  if (isAndroid()) return 'android';
  return 'desktop';
}

/** `navigator.bluetooth` must exist *and* expose the device chooser. */
export function hasWebBluetoothApi(): boolean {
  if (typeof navigator === 'undefined') return false;
  const bluetooth = (navigator as Navigator & { bluetooth?: Bluetooth }).bluetooth;
  return !!bluetooth && typeof bluetooth.requestDevice === 'function';
}

/**
 * Android browsers / webviews that advertise the API but cannot scan reliably.
 * Chrome, Edge, Opera, Brave and Vivaldi all keep the plain `Chrome/` UA and are
 * deliberately not matched here.
 */
const UNRELIABLE_ANDROID_BROWSER =
  /SamsungBrowser|Firefox|UCBrowser|Quark|MiuiBrowser|HuaweiBrowser|VivoBrowser|HeyTapBrowser|OppoBrowser|MicroMessenger|QQBrowser\/|; wv\)|Version\/4\.0/i;

export function isUnreliableAndroidBrowser(): boolean {
  return isAndroid() && UNRELIABLE_ANDROID_BROWSER.test(navigator.userAgent);
}

/**
 * True only when the current browser can be expected to reach a BLE trainer.
 * Used to decide between the connect UI and the platform tutorial.
 */
export function isWebBluetoothUsable(): boolean {
  if (!hasWebBluetoothApi()) return false;
  if (isUnreliableAndroidBrowser()) return false;
  return true;
}
