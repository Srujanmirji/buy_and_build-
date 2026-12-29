/**
 * What an upload needs beyond a plain request: how far it has got, a way to
 * stop it, and another go for a piece the network dropped. Kept free of React
 * Native so it is tested without a phone.
 */

import { TIMEOUT_MESSAGE } from './network.ts';

export interface UploadOptions {
  /** Stops the upload. */
  signal?: AbortSignal;
  /** How much of the file has been sent, from 0 to 1. */
  onProgress?: (fraction: number) => void;
}

export const UPLOAD_CANCELLED = 'Upload cancelled.';

/** Cancelling is the person's own choice, so its message is plain text and not an error's red. */
export function uploadMessageColor(message: string): 'ink' | 'danger' {
  return message.endsWith(UPLOAD_CANCELLED) ? 'ink' : 'danger';
}

export function stopIfCancelled(signal?: AbortSignal): void {
  if (signal?.aborted) throw new Error(UPLOAD_CANCELLED);
}

/**
 * How much of a request has gone, from 0 to 1. React Native 0.86 counts every
 * byte twice on Android (its ProgressRequestBody.kt), so there it is halved; a
 * test fails once React Native counts right.
 */
export function sentFraction(loaded: number, total: number, os = process.env.EXPO_OS): number {
  return Math.min(1, loaded / total / (os === 'android' ? 2 : 1));
}

/** fetch for one upload, by XMLHttpRequest: fetch cannot say how much has been sent. */
export function progressFetch({ signal, onProgress }: UploadOptions) {
  return (url: string, init: RequestInit): Promise<Response> =>
    new Promise((resolve, reject) => {
      const request = new XMLHttpRequest();
      const abort = () => request.abort();
      const settle = () => {
        signal?.removeEventListener('abort', abort);
        init.signal?.removeEventListener('abort', abort);
      };
      const fail = () => {
        settle();
        reject(new TypeError('Network request failed'));
      };
      request.open(init.method ?? 'POST', url);
      for (const [name, value] of Object.entries((init.headers ?? {}) as Record<string, string>)) {
        request.setRequestHeader(name, value);
      }
      request.upload.onprogress = (event) => {
        if (event.lengthComputable && event.total > 0) {
          onProgress?.(sentFraction(event.loaded, event.total));
        }
      };
      request.onload = () => {
        settle();
        resolve(new Response(request.responseText || null, { status: request.status }));
      };
      request.onerror = fail;
      request.onabort = fail;
      signal?.addEventListener('abort', abort);
      init.signal?.addEventListener('abort', abort);
      request.send(init.body as XMLHttpRequestBodyInit);
      if (signal?.aborted || init.signal?.aborted) abort();
    });
}

const TRIES = 3;

/** A gateway answered for the server, which may have the request all the same. */
export function isGatewayAnswer(cause: unknown): boolean {
  const status = cause instanceof Error ? (cause as Error & { status?: number }).status : undefined;
  return status !== undefined && status >= 502 && status <= 504;
}

/** No answer, or a gateway's: worth sending again. A refusal from the API is not, nor is one that took minutes already. */
function isDropped(cause: unknown): boolean {
  if (cause instanceof TypeError) return cause.message !== TIMEOUT_MESSAGE;
  return isGatewayAnswer(cause);
}

/** For requests that are safe to repeat: tried three times in all, a little further apart each time. */
export async function retryDropped<T>(
  send: () => Promise<T>,
  signal?: AbortSignal,
  waitMs = 1000,
): Promise<T> {
  for (let attempt = 1; ; attempt += 1) {
    stopIfCancelled(signal);
    try {
      return await send();
    } catch (cause) {
      stopIfCancelled(signal);
      if (attempt >= TRIES || !isDropped(cause)) throw cause;
      await new Promise((resolve) => setTimeout(resolve, waitMs * attempt));
    }
  }
}

/**
 * A file sent in pieces, in order. The server takes each place once: a piece
 * refused as out of order is there already, and only its answer was lost. That
 * can be the first try, as Android resends a dropped request by itself.
 * Finishing the upload checks the whole size.
 */
export async function sendInPieces(
  file: Pick<Blob, 'size' | 'slice'>,
  pieceBytes: number,
  send: (index: number, piece: Blob, options: UploadOptions) => Promise<unknown>,
  { signal, onProgress }: UploadOptions = {},
  waitMs?: number,
): Promise<void> {
  onProgress?.(0);
  for (let index = 0, start = 0; start < file.size; index += 1, start += pieceBytes) {
    const piece = file.slice(start, start + pieceBytes);
    await retryDropped(
      async () => {
        try {
          await send(index, piece, {
            signal,
            onProgress:
              onProgress && ((fraction) => onProgress((start + fraction * piece.size) / file.size)),
          });
        } catch (cause) {
          const code =
            cause instanceof Error ? (cause as Error & { code?: string }).code : undefined;
          if (code !== 'PIECE_OUT_OF_ORDER') throw cause;
        }
      },
      signal,
      waitMs,
    );
    onProgress?.((start + piece.size) / file.size);
  }
}
