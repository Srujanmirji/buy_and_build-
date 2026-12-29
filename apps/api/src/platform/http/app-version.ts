import type { Request, RequestHandler } from 'express';
import type { Logger } from 'pino';

import { UpgradeRequiredError } from './app-error.js';

const APP_PLATFORMS = new Set(['android', 'ios']);

/** The phone app names its platform on every call; the website never sends this. */
export function isFromApp(request: Request): boolean {
  return APP_PLATFORMS.has(request.get('x-app-platform')?.trim().toLowerCase() ?? '');
}

/** "1.10" as [1, 10, 0], or null for anything that is not a plain version. */
function parseVersion(text: string | undefined): number[] | null {
  const match = /^(\d+)(?:\.(\d+))?(?:\.(\d+))?$/.exec(text?.trim() ?? '');
  return match ? match.slice(1).map((part) => Number(part ?? 0)) : null;
}

function isBelow(version: number[], minimum: number[]): boolean {
  const differs = version.findIndex((part, index) => part !== minimum[index]);
  return differs !== -1 && version[differs]! < minimum[differs]!;
}

/**
 * Tells an app older than MIN_APP_VERSION to update, with a 426.
 *
 * Off while the setting is empty or unreadable, and only ever for a request
 * that says it is our app and says which version: a mistake here would lock
 * every customer out, so whatever is unclear is let through.
 */
export function requireCurrentApp(logger: Logger): RequestHandler {
  const setting = process.env.MIN_APP_VERSION?.trim() ?? '';
  const minimum = parseVersion(setting);
  if (!minimum) {
    if (setting !== '') logger.warn('MIN_APP_VERSION is not a version like 1.2.0; no app is asked to update');
    return (_request, _response, next) => next();
  }

  return (request, _response, next) => {
    const version = isFromApp(request) ? parseVersion(request.get('x-app-version')) : null;
    next(
      version && isBelow(version, minimum)
        ? new UpgradeRequiredError(
            'APP_UPDATE_REQUIRED',
            'This version of the app is too old. Update it to carry on.',
          )
        : undefined,
    );
  };
}
