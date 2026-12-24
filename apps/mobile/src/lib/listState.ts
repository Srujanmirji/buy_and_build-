/** Which of the four faces a list shows. */
export type ListState = 'loading' | 'error' | 'empty' | 'ready';

/** Old data wins over a new error, so going offline does not empty a list that was on screen. */
export function listState(data: readonly unknown[] | undefined, error: unknown): ListState {
  if (data === undefined) return error ? 'error' : 'loading';
  return data.length === 0 ? 'empty' : 'ready';
}
