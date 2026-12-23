export const OFFLINE_MESSAGE = 'You seem to be offline. Check your connection and try again.';

/**
 * Runs a request. One that never reached the server is reworded here, once:
 * React Native rejects with "Network request failed", and most screens show an
 * error's own message. Still a TypeError without a status, which is how the
 * rest of the app tells "no answer" from a refusal.
 */
export async function reachServer(request: () => Promise<Response>): Promise<Response> {
  try {
    return await request();
  } catch (cause) {
    throw new TypeError(OFFLINE_MESSAGE, { cause });
  }
}
