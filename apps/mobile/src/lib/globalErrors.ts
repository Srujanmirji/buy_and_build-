/** Each opening of the app reports this many errors from outside a screen, at most. */
const MOST = 3;

type Handler = (error: unknown, isFatal?: boolean) => void;

export interface ErrorSources {
  report: (error: Error) => void;
  errorUtils: { getGlobalHandler: () => Handler; setGlobalHandler: (handler: Handler) => void };
  /** Hermes; absent under another engine. */
  hermes?: {
    enablePromiseRejectionTracker?: (options: {
      allRejections: boolean;
      onUnhandled: (id: number, rejection: unknown) => void;
    }) => void;
  };
}

/** Reports errors no screen catches: a JavaScript error, or a promise nobody handled. */
export function catchGlobalErrors({ report, errorUtils, hermes }: ErrorSources): void {
  const seen = new Set<string>();
  let isReporting = false;

  const tell = (thrown: unknown) => {
    if (isReporting || seen.size >= MOST) return;
    isReporting = true;
    try {
      // Only an Error's own words are sent: anything else thrown could hold what somebody typed.
      const error = thrown instanceof Error ? thrown : new Error(`A ${typeof thrown} was thrown`);
      if (!seen.has(error.message)) {
        seen.add(error.message);
        report(error);
      }
    } catch {
      // Reporting must never be a second failure.
    } finally {
      isReporting = false;
    }
  };

  const previous = errorUtils.getGlobalHandler();
  errorUtils.setGlobalHandler((error, isFatal) => {
    tell(error);
    previous(error, isFatal);
  });
  hermes?.enablePromiseRejectionTracker?.({
    allRejections: true,
    onUnhandled: (_id, rejection) => tell(rejection),
  });
}
