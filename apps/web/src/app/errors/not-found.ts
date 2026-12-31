import { RouteErrorBoundary } from '../../shared/components/RouteErrorBoundary';

export const meta = () => [{ title: 'Page not found — Buy N Build' }];

/**
 * A URL that matches nothing.
 *
 * It used to render a not-found screen with a 200 beside it, which tells a
 * crawler the page exists and is simply rather empty — a soft 404, and the
 * fastest way to get thousands of imaginary locality pages indexed. Throwing
 * the status is what makes it a real 404; the boundary below turns it into the
 * same screen a visitor saw before, inside the shell.
 */
export function loader(): never {
  throw new Response('Not found', { status: 404 });
}

export { RouteErrorBoundary as ErrorBoundary };
