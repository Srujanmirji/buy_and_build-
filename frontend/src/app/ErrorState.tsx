import { Button } from '@buybuild/ui/Button';
import { ERROR_CONTENT, type ErrorKind } from './errorContent';

interface ErrorStateProps {
  kind: ErrorKind;
  /** Shown under the body. Use for a server-provided reference, never a stack. */
  detail?: string;
  /** Retry in place. Falls back to a full reload when not supplied. */
  onRetry?: () => void;
}

/**
 * The single error screen. Every error surface in the app renders this so the
 * 404, a thrown route error, a dead backend and an offline device all look and
 * behave the same way.
 *
 * Navigation here is plain <a>, never react-router's <Link>. The top-level
 * ErrorBoundary sits ABOVE RouterProvider, so when the router itself is what
 * failed there is no router context and a <Link> throws — crashing inside the
 * error handler and leaving a white screen, in precisely the case this screen
 * exists to cover. A full page load is also the better behaviour here: it
 * discards whatever broken state caused the error.
 */
export function ErrorState({ kind, detail, onRetry }: ErrorStateProps) {
  const content = ERROR_CONTENT[kind];
  const handleRetry = onRetry ?? (() => window.location.reload());

  return (
    // A <div>, not a <main>: inside a route this renders within AppShell's
    // <main>, and two main landmarks on one page is invalid. ErrorBoundary,
    // which renders outside AppShell, supplies its own.
    //
    // aria-live rather than role="alert" — an explicit role REPLACES the
    // implicit one, so role="alert" on a landmark element silently strips the
    // landmark. role="alert" implies exactly this aria-live value anyway.
    <div
      aria-live="assertive"
      className="min-h-[70vh] bg-surface text-on-surface flex items-center justify-center px-4 sm:px-6 py-14"
    >
      <div className="max-w-lg w-full text-center" data-testid={`error-${kind}`}>
        <span aria-hidden="true" className="text-5xl sm:text-6xl block">
          {content.icon}
        </span>

        {content.code && (
          <span className="inline-block mt-5 px-3 py-1 rounded-full bg-surface-container-high text-on-surface-variant text-[11px] font-black tracking-wider">
            {content.code}
          </span>
        )}

        <h1 className="font-heading font-black text-2xl sm:text-3xl text-on-surface mt-4 text-balance">
          {content.title}
        </h1>

        <p className="text-on-surface-variant text-sm mt-3 leading-relaxed">{content.body}</p>

        {content.reassurance && (
          <p className="text-sm font-bold text-on-surface mt-4 px-4 py-3 rounded-xl bg-surface-container-low border border-outline-variant">
            {content.reassurance}
          </p>
        )}

        {detail && (
          <p className="text-xs text-on-surface-variant mt-4 font-mono break-words">{detail}</p>
        )}

        <div className="flex flex-col sm:flex-row gap-3 justify-center mt-8">
          {content.isRetryable && (
            <Button variant="primary" size="lg" onClick={handleRetry}>
              Try again
            </Button>
          )}

          <a href={kind === 'unauthorized' ? '/auth' : '/'}>
            <Button variant={content.isRetryable ? 'outline' : 'primary'} size="lg">
              {kind === 'unauthorized' ? 'Sign in' : 'Go to homepage'}
            </Button>
          </a>
        </div>

        <p className="text-xs text-on-surface-variant mt-8">
          Still stuck?{' '}
          <a href="/support" className="font-bold underline text-on-surface">
            Contact support
          </a>
          .
        </p>
      </div>
    </div>
  );
}
