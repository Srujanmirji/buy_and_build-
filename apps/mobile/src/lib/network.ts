export const OFFLINE_MESSAGE = 'You seem to be offline. Check your connection and try again.';
/** Says nothing about whether a write arrived: it may have. */
export const TIMEOUT_MESSAGE = 'This is taking too long. Check your connection and try again.';

/** React Native sets no time limit of its own, so a stalled connection would spin for ever. */
const REQUEST_LIMIT_MS = 20_000;
/** A save given up on may still arrive and be sent twice, so it waits as long as the website does. */
export const WRITE_LIMIT_MS = 30_000;
/** An 8 MB photo or video piece on a slow connection takes minutes. As long as the website waits. */
export const UPLOAD_LIMIT_MS = 240_000;

/** It never reached the server. A timeout is not that: the phone may have a good connection to a slow server. */
export function isOffline(cause: unknown): boolean {
  return cause instanceof Error && cause.message === OFFLINE_MESSAGE;
}

/**
 * Runs a request, reading its answer included. One that never reached the
 * server, or was not answered in time, is reworded here, once: React Native
 * rejects with "Network request failed", and most screens show an error's own
 * message. Still a TypeError without a status, which is how the rest of the
 * app tells "no answer" from a refusal.
 */
export async function reachServer<T>(
  request: (signal: AbortSignal) => Promise<T>,
  limitMs: number = REQUEST_LIMIT_MS,
  /** Aborted when nobody wants the answer any more, such as for an older search. */
  cancel?: AbortSignal,
): Promise<T> {
  const controller = new AbortController();
  const stop = () => controller.abort();
  if (cancel?.aborted) stop();
  else cancel?.addEventListener('abort', stop);
  let timer: ReturnType<typeof setTimeout> | undefined;
  // Raced, not left to the abort: a body that fails to read is taken as empty by the caller.
  const limit = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new TypeError(TIMEOUT_MESSAGE));
      controller.abort();
    }, limitMs);
  });

  try {
    return await Promise.race([
      request(controller.signal).catch((cause: unknown) => {
        throw new TypeError(OFFLINE_MESSAGE, { cause });
      }),
      limit,
    ]);
  } finally {
    clearTimeout(timer);
    cancel?.removeEventListener('abort', stop);
  }
}
