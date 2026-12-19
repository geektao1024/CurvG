import { useCallback, useRef, useState } from 'react';

import { ApiError, apiPost } from '@/lib/api-client';
import {
  PHOTO_MAX_DATA_URL,
  PHOTO_MAX_SIDE,
  type PhotoReadResult,
} from '@/lib/solver/photo';
import type { SolveBlockReason } from '@/lib/solver/types';

/**
 * Photo input (docs/SOLVER_PLAN.md §6 step 1.5): shrink the photo in the
 * browser, send it to /api/solve/read, and hand the problem text back.
 * Re-encoding through a canvas drops EXIF, so no location leaves the device.
 */

export type PhotoState =
  | { status: 'idle' }
  | { status: 'reading'; preview: string }
  | { status: 'read'; preview: string }
  | { status: 'choose'; preview: string; problems: string[] }
  | { status: 'error'; preview?: string; message: string };

export type PhotoReaderCopy = {
  nothing: string;
  failed: string;
  unsupported: string;
  /** Out of problems today, where no wall can open (the home page). */
  limit: string;
  /** Today's photo reads are used up. */
  dailyLimit: string;
  /** Sent again within a few seconds. */
  tooFast: string;
};

async function loadImage(file: File): Promise<ImageBitmap | HTMLImageElement> {
  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(file, { imageOrientation: 'from-image' });
    } catch {
      // Fall through to <img>, which some browsers decode more formats with.
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** A JPEG data URL no longer than PHOTO_MAX_SIDE on its long side. */
export async function preparePhoto(file: File): Promise<string> {
  const image = await loadImage(file);
  const width = 'naturalWidth' in image ? image.naturalWidth : image.width;
  const height = 'naturalHeight' in image ? image.naturalHeight : image.height;
  if (!width || !height) throw new Error('empty image');
  const scale = Math.min(1, PHOTO_MAX_SIDE / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('no canvas');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  if ('close' in image) image.close();
  let quality = 0.85;
  let url = canvas.toDataURL('image/jpeg', quality);
  while (url.length > PHOTO_MAX_DATA_URL && quality > 0.45) {
    quality -= 0.15;
    url = canvas.toDataURL('image/jpeg', quality);
  }
  if (url.length > PHOTO_MAX_DATA_URL) throw new Error('too large');
  return url;
}

export function usePhotoReader({
  copy,
  onText,
  onBlocked,
}: {
  copy: PhotoReaderCopy;
  /** The problem read (or picked from several). */
  onText: (text: string) => void;
  /** Out of problems for today: open the wall. */
  onBlocked?: (reason: SolveBlockReason) => void;
}) {
  const [state, setState] = useState<PhotoState>({ status: 'idle' });
  const run = useRef(0);

  const read = useCallback(
    async (file: File) => {
      const mine = ++run.current;
      let preview: string;
      try {
        preview = await preparePhoto(file);
      } catch {
        setState({ status: 'error', message: copy.unsupported });
        return;
      }
      if (mine !== run.current) return;
      setState({ status: 'reading', preview });
      try {
        const data = await apiPost<PhotoReadResult>('/api/solve/read', {
          image: preview,
        });
        if (mine !== run.current) return;
        const problems = data?.problems ?? [];
        if (problems.length === 0) {
          setState({ status: 'error', preview, message: copy.nothing });
        } else if (problems.length === 1) {
          onText(problems[0]);
          setState({ status: 'read', preview });
        } else {
          setState({ status: 'choose', preview, problems });
        }
      } catch (error) {
        if (mine !== run.current) return;
        const reason =
          error instanceof ApiError
            ? (error.data as { reason?: SolveBlockReason } | undefined)?.reason
            : undefined;
        if (reason) {
          if (onBlocked) {
            setState({ status: 'idle' });
            onBlocked(reason);
          } else {
            setState({ status: 'error', preview, message: copy.limit });
          }
          return;
        }
        // Server text is English only; show our own words for each case.
        const photoLimit =
          error instanceof ApiError &&
          (error.data as { limit?: string } | undefined)?.limit === 'photo';
        setState({
          status: 'error',
          preview,
          message:
            error instanceof ApiError && error.status === 429
              ? photoLimit
                ? copy.dailyLimit
                : copy.tooFast
              : copy.failed,
        });
      }
    },
    [copy, onBlocked, onText]
  );

  const choose = useCallback(
    (text: string) => {
      onText(text);
      setState((s) =>
        s.status === 'choose' ? { status: 'read', preview: s.preview } : s
      );
    },
    [onText]
  );

  const clear = useCallback(() => {
    run.current += 1;
    setState({ status: 'idle' });
  }, []);

  return { state, read, choose, clear };
}
