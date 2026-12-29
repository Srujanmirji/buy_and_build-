import { useRef, useState } from 'react';
import type { UploadOptions } from './upload';

/** One upload at a time on a screen: its whole-number percentage, and a way to stop it. */
export function useUpload() {
  const [percent, setPercent] = useState<number | null>(null);
  const controller = useRef<AbortController | null>(null);

  /** Call as the upload starts, and hand what it returns to the upload. */
  const start = (): UploadOptions => {
    const next = new AbortController();
    controller.current = next;
    setPercent(null);
    return {
      signal: next.signal,
      onProgress: (fraction) => setPercent(Math.floor(fraction * 100)),
    };
  };

  return { percent, start, cancel: () => controller.current?.abort() };
}
