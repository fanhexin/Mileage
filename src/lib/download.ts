/**
 * Browser-side file saving.
 *
 * Where the File System Access API exists (desktop Chromium) the user gets a real
 * "save as" dialog and can put the file in any folder. Everywhere else — mobile,
 * Safari, Firefox, embedded webviews — a plain anchor download is triggered and the
 * browser decides where it lands (or asks, depending on its download settings).
 */

interface SaveFilePickerHandle {
  createWritable(): Promise<{
    write(data: Uint8Array): Promise<void>;
    close(): Promise<void>;
  }>;
}

type SaveFilePicker = (options?: {
  suggestedName?: string;
  types?: { description: string; accept: Record<string, string[]> }[];
}) => Promise<SaveFilePickerHandle>;

export type SaveResult = 'saved' | 'cancelled';

/** Plain anchor download: the file always lands in the browser's download folder. */
function anchorDownload(bytes: Uint8Array, fileName: string): void {
  const url = URL.createObjectURL(new Blob([bytes], { type: 'application/octet-stream' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.rel = 'noopener';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  // Give the browser a moment to start the download before revoking the blob.
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/**
 * Always download into the browser's download folder, never asking where to save.
 * Used by the manual Strava upload flow: a file sitting in the download shelf can be
 * dragged straight onto Strava's upload page.
 */
export function downloadBinaryFile(bytes: Uint8Array, fileName: string): void {
  anchorDownload(bytes, fileName);
}

export async function saveBinaryFile(
  bytes: Uint8Array,
  fileName: string,
  description = 'FIT 活动文件'
): Promise<SaveResult> {
  const picker = (window as Window & { showSaveFilePicker?: SaveFilePicker }).showSaveFilePicker;
  if (typeof picker === 'function') {
    try {
      const handle = await picker({
        suggestedName: fileName,
        types: [{ description, accept: { 'application/octet-stream': ['.fit'] } }]
      });
      const writable = await handle.createWritable();
      await writable.write(bytes);
      await writable.close();
      return 'saved';
    } catch (error) {
      // The user closed the dialog: nothing was saved, and no fallback download should fire.
      if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled';
      // SecurityError / NotAllowedError (cross-origin iframe, no user activation, …): fall back.
    }
  }

  anchorDownload(bytes, fileName);
  return 'saved';
}
