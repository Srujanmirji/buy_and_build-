interface Report {
  message: string;
  stack?: string;
  path?: string;
  componentStack?: string;
}

/** Anything long enough to be somebody's phone number, Aadhaar or account number. */
const withoutNumbers = (text: string) => text.replace(/\d[\d\s-]{8,}\d/g, '[number]');

/**
 * What a crash tells us: no name, no number, no search words. The server takes
 * these fields only, so the app and its version lead the message. The lengths
 * are the server's limits.
 */
export function errorReport(
  error: unknown,
  { platform, version, path, componentStack }: { platform: string; version: string; path?: string; componentStack?: string },
): Report {
  const { message, stack } = error instanceof Error ? error : { message: String(error), stack: undefined };
  return {
    message: withoutNumbers(`[app ${platform} ${version}] ${message}`).slice(0, 500),
    ...(stack ? { stack: withoutNumbers(stack).slice(0, 4000) } : {}),
    ...(path ? { path: path.replace(/[?#].*$/s, '').slice(0, 200) } : {}),
    ...(componentStack ? { componentStack: componentStack.slice(0, 4000) } : {}),
  };
}
