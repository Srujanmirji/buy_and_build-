import type { Logger } from 'pino';

export type OutsideService = 'apple' | 'cashfree' | 'expo' | 'google' | 'msg91' | 'r2';

let log: Pick<Logger, 'info' | 'warn'> | undefined;

/** Set once as the server starts. Until then, as in scripts and tests, nothing is written. */
export function logOutboundCalls(logger: Pick<Logger, 'info' | 'warn'>): void {
  log = logger;
}

/**
 * One line per call to an outside service: which, how long it took to answer,
 * and with what status. Nothing else is taken from the call, as addresses,
 * bodies and headers can carry phone numbers and keys.
 */
export async function timed<T>(service: OutsideService, call: () => Promise<T>): Promise<T> {
  const startedAt = performance.now();
  const write = (outcome: unknown, failure?: unknown) => {
    // A `fetch` answer has `status`; the storage client's has `$metadata`.
    const { status, $metadata } = (outcome ?? {}) as {
      status?: unknown;
      $metadata?: { httpStatusCode?: number };
    };
    const statusCode = typeof status === 'number' ? status : $metadata?.httpStatusCode;
    const failed = statusCode === undefined && failure !== undefined;
    const level = failed || (statusCode ?? 0) >= 500 ? 'warn' : 'info';
    log?.[level](
      {
        service,
        statusCode,
        durationMs: Number((performance.now() - startedAt).toFixed(2)),
        error: failed ? (failure as Error | null)?.name : undefined,
      },
      'outbound call',
    );
  };

  try {
    const result = await call();
    write(result);
    return result;
  } catch (error) {
    write(error, error);
    throw error;
  }
}
