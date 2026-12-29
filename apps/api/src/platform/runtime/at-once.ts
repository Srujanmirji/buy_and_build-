import { ServiceUnavailableError } from '../http/app-error.js';

/**
 * Runs at most `atOnce` of the tasks given to it at the same time, the rest in
 * the order they came. With `maxWaiting` already in line, a new one is refused.
 * Counted per process.
 */
export function limitAtOnce(atOnce: number, maxWaiting: number) {
  let running = 0;
  const waiting: (() => void)[] = [];

  return async <T>(task: () => Promise<T>): Promise<T> => {
    if (running < atOnce) running += 1;
    else if (waiting.length < maxWaiting) await new Promise<void>((start) => waiting.push(start));
    else {
      throw new ServiceUnavailableError(
        'UPLOADS_BUSY',
        'Too many files are being processed. Try again in a few seconds.',
      );
    }
    try {
      return await task();
    } finally {
      // The place passes to the next in line, so a newcomer cannot slip in ahead.
      const next = waiting.shift();
      if (next) next();
      else running -= 1;
    }
  };
}
