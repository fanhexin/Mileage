/**
 * Manual Strava upload (no API, no server).
 *
 * A page cannot touch strava.com's upload form — cross-origin — and Strava offers no
 * deep link that pre-fills a file or a title, and it ignores any title stored inside a
 * FIT file. So the most a static site can do is remove the friction around the two
 * steps the user has to perform by hand:
 *
 *   1. download the FIT into the browser's download folder (so it can be dragged
 *      straight onto the upload page),
 *   2. open Strava's upload page in a new tab,
 *   3. put the activity title on the clipboard so it can be pasted.
 *
 * All three must run synchronously inside the click that started them, otherwise the
 * popup and the clipboard write are refused for lack of user activation.
 */
import { downloadBinaryFile } from '@/lib/download';
import { tr } from '@/lib/i18n';

/** Strava's manual file-upload page (the app cannot import files at all). */
export const STRAVA_UPLOAD_URL = 'https://www.strava.com/upload/select';

/** Default activity title: "<课程名> · Mileage 室内骑行". */
export function stravaActivityTitle(workoutName: string): string {
  const name = workoutName.replace(/\s+/g, ' ').trim();
  const suffix = tr('Mileage 室内骑行');
  return name ? `${name} · ${suffix}` : suffix;
}

/** Opens the upload page; returns false when the browser blocked the new tab. */
export function openStravaUploadPage(): boolean {
  const win = window.open(STRAVA_UPLOAD_URL, '_blank');
  if (!win) return false;
  try {
    win.opener = null;
  } catch {
    // Some browsers refuse the assignment; the tab is already open, which is enough.
  }
  return true;
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Permission denied / insecure context: try the legacy path below.
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const copied = document.execCommand('copy');
    area.remove();
    return copied;
  } catch {
    return false;
  }
}

export interface ManualUploadStart {
  /** False when the browser blocked the Strava tab. */
  opened: boolean;
  /** Resolves once the clipboard write succeeded or failed. */
  copied: Promise<boolean>;
}

/** Runs the whole hand-off inside the current user gesture. */
export function startStravaManualUpload(bytes: Uint8Array, fileName: string, title: string): ManualUploadStart {
  const opened = openStravaUploadPage();
  downloadBinaryFile(bytes, fileName);
  return { opened, copied: copyToClipboard(title) };
}

/** Phones cannot drag files; they pick them from the file manager instead. */
export function isTouchDevice(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches;
}
