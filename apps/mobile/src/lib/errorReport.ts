interface Report {
  message: string;
  stack?: string;
  path?: string;
  componentStack?: string;
}

/** Anything long enough to be somebody's phone number, Aadhaar or account number. */
const withoutNumbers = (text: string) => text.replace(/\d[\d\s-]{8,}\d/g, '[number]');

/** An address loses its query, which can hold a search or a place; line and column stay. */
const QUERY = /\?[^\s'"()]*?(?=(?::\d+){0,2}(?:[\s'"()]|$))/g;
const cleaned = (text: string) => withoutNumbers(text.replace(QUERY, ''));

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
    message: cleaned(`[app ${platform} ${version}] ${message}`).slice(0, 500),
    ...(stack ? { stack: cleaned(stack).slice(0, 4000) } : {}),
    ...(path ? { path: path.replace(/[?#].*$/s, '').slice(0, 200) } : {}),
    ...(componentStack ? { componentStack: componentStack.slice(0, 4000) } : {}),
  };
}
