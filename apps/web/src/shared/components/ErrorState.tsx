import { Button } from '@buybuild/ui/Button';
import { ERROR_CONTENT, type ErrorKind } from '../lib/error-content';
import { MarketplaceIcon } from './MarketplaceIcon';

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
      className="relative flex min-h-[70vh] items-center justify-center overflow-hidden bg-surface px-4 py-12 text-on-surface sm:px-6 sm:py-16"
    >
      <div
        aria-hidden="true"
        className="absolute -right-24 top-14 h-64 w-64 rounded-full border-[44px] border-blue-100/70"
      />
      <div
        aria-hidden="true"
        className="absolute -bottom-24 -left-20 h-52 w-52 rounded-[48px] bg-amber-100/70"
      />

      <div
        className="relative grid w-full max-w-5xl grid-cols-[minmax(0,1fr)] overflow-hidden rounded-3xl border border-outline-variant bg-surface-container-lowest shadow-[0_28px_80px_rgba(9,38,52,0.12)] md:grid-cols-[0.8fr_1.2fr]"
        data-testid={`error-${kind}`}
      >
        <div className="relative flex min-h-[250px] flex-col justify-between overflow-hidden bg-brand-ink p-7 text-white sm:min-h-[310px] sm:p-10">
          <div
            aria-hidden="true"
            className="absolute -right-12 -top-12 h-40 w-40 rounded-full border-[30px] border-[#F9F9F9]/5"
          />
          <div
            aria-hidden="true"
            className="absolute bottom-12 right-8 h-3 w-20 rounded-full bg-primary-container"
          />

          <span className="relative inline-flex h-14 w-14 items-center justify-center rounded-2xl border border-[#F9F9F9]/15 bg-[#F9F9F9]/10 shadow-sm sm:h-16 sm:w-16">
            <MarketplaceIcon name={content.icon} className="h-7 w-7 sm:h-8 sm:w-8" />
          </span>

          <div className="relative mt-12">
            <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-blue-200">
              Buy N Build
            </p>
            <p className="!mt-2 font-heading text-6xl font-extrabold leading-none tracking-[-0.06em] text-white sm:text-7xl">
              {content.code ?? 'Oops'}
            </p>
          </div>
        </div>

        {/* `!`: the property pages reset paragraph margins with a rule that outranks a plain class. */}
        <div className="flex flex-col justify-center p-[min(1.75rem,8.75vw)] sm:p-10 md:p-12">
          <h1 className="text-balance font-heading text-3xl font-extrabold leading-tight tracking-[-0.035em] text-on-surface sm:text-4xl">
            {content.title}
          </h1>

          <p className="!mt-4 max-w-xl text-sm leading-6 text-on-surface-variant sm:text-base sm:leading-7">
            {content.body}
          </p>

          {content.reassurance && (
            <p className="!mt-5 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm font-bold text-on-surface">
              {content.reassurance}
            </p>
          )}

          {detail && (
            <p className="!mt-4 break-words rounded-lg bg-slate-100 px-3 py-2 font-mono text-xs text-on-surface-variant">
              {detail}
            </p>
          )}

          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            {content.isRetryable && (
              <Button variant="primary" size="lg" onClick={handleRetry}>
                Try again
              </Button>
            )}

            <a href={kind === 'unauthorized' ? '/auth' : '/'}>
              <Button
                variant={content.isRetryable ? 'outline' : 'secondary'}
                size="lg"
                className="w-full"
              >
                {kind === 'unauthorized' ? 'Sign in' : 'Go to homepage'}
              </Button>
            </a>
          </div>

          <p className="!mt-7 text-xs text-on-surface-variant">
            Still stuck?{' '}
            <a href="/support" className="font-bold text-primary underline underline-offset-4">
              Contact support
            </a>
            .
          </p>
        </div>
      </div>
    </div>
  );
}
