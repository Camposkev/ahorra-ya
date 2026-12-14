export type ShareResult = 'shared' | 'downloaded' | 'cancelled';

interface ShareDataWithFiles {
  files?: File[];
  title?: string;
  text?: string;
  url?: string;
}

type ShareNavigator = Navigator & {
  canShare?: (data?: ShareDataWithFiles) => boolean;
  share?: (data?: ShareDataWithFiles) => Promise<void>;
};

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = 'noopener';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export async function shareFile(
  blob: Blob,
  filename: string,
  title: string,
  text?: string,
): Promise<ShareResult> {
  const file = new File([blob], filename, {
    type: blob.type || 'application/octet-stream',
  });
  const nav = navigator as ShareNavigator;

  if (nav.share && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title, text });
      return 'shared';
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        return 'cancelled';
      }
    }
  }

  downloadBlob(blob, filename);
  return 'downloaded';
}
