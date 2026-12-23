import type { ShouldRevalidateFunctionArgs } from 'react-router';

/**
 * Same route, new filters: the browser runs the search itself, so the
 * server loader is not asked to run it a second time.
 */
export function shouldRevalidateOnPathOnly({ currentUrl, nextUrl }: ShouldRevalidateFunctionArgs) {
  return currentUrl.pathname !== nextUrl.pathname;
}
