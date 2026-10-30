import type { MarketplaceIconName } from '../components/MarketplaceIcon';

/**
 * Every error the user can land on, and exactly what we tell them.
 *
 * The copy is the point of this file. An error screen has one job: say what
 * happened, say whether it was the user's fault, and say what to do next. So
 * each entry answers all three, in plain English rather than status-code
 * language — "our servers are busy" reads better than "503 Service
 * Unavailable" to someone trying to buy cement.
 */

export type ErrorKind =
  | 'not_found'
  | 'server_error'
  | 'server_busy'
  | 'service_down'
  | 'server_unreachable'
  | 'maintenance'
  | 'offline'
  | 'forbidden'
  | 'unauthorized'
  | 'unknown';

export interface ErrorContent {
  /** Shown as a small badge. Omitted where an HTTP code would mislead. */
  code?: string;
  icon: MarketplaceIconName;
  title: string;
  body: string;
  /** Whether a retry could plausibly succeed. Drives the Try again button. */
  isRetryable: boolean;
  /** Extra reassurance where the user may fear they lost work or money. */
  reassurance?: string;
}

export const ERROR_CONTENT: Record<ErrorKind, ErrorContent> = {
  not_found: {
    code: '404',
    icon: 'compass',
    title: 'This page does not exist',
    body: 'The link may be broken, or the listing may have been removed by its owner. Nothing is wrong with your account.',
    isRetryable: false,
  },

  server_error: {
    code: '500',
    icon: 'tool',
    title: 'Something broke on our side',
    body: 'Our server hit a problem while handling your request. This is our fault, not yours, and the team is alerted automatically.',
    isRetryable: true,
    reassurance: 'No payment was taken and nothing was ordered.',
  },

  server_busy: {
    code: '503',
    icon: 'clock',
    title: 'Our servers are busy right now',
    body: 'More people are using Buy N Build than usual. This normally clears within a minute.',
    isRetryable: true,
    reassurance: 'Your cart and your listings are safe.',
  },

  // A 503 from our own API means a part of the platform it depends on (the
  // database, usually) is not answering. That is an outage, and saying "busy"
  // would make people think waiting a minute will fix it.
  service_down: {
    code: '503',
    icon: 'zap',
    title: 'Buy N Build is temporarily down',
    body: 'Our servers are not responding right now. We know, and we are working to bring them back. Please try again in a few minutes.',
    isRetryable: true,
    reassurance: 'Your account, listings and orders are safe.',
  },

  server_unreachable: {
    icon: 'zap',
    title: 'We cannot reach our servers',
    body: 'The request timed out before our server answered. This is usually a temporary network problem between you and us.',
    isRetryable: true,
    reassurance: 'Anything already saved is still there.',
  },

  maintenance: {
    icon: 'tool',
    title: 'Buy N Build is down for maintenance',
    body: 'We are upgrading the platform and will be back shortly. Planned maintenance is announced in advance on our support page.',
    isRetryable: true,
  },

  offline: {
    icon: 'wifi',
    title: 'You are offline',
    body: 'Your device has no internet connection. Check your mobile data or Wi-Fi, then try again.',
    isRetryable: true,
    reassurance: 'This page will recover on its own once you are back online.',
  },

  forbidden: {
    code: '403',
    icon: 'lock',
    title: 'You do not have access to this',
    body: 'This page belongs to another account, or needs a role your account does not have. If you believe this is wrong, contact support.',
    isRetryable: false,
  },

  unauthorized: {
    code: '401',
    icon: 'user',
    title: 'Please sign in to continue',
    body: 'You need to be signed in to view this page. Your session may simply have expired.',
    isRetryable: false,
  },

  unknown: {
    icon: 'alert',
    title: 'Something went wrong',
    body: 'An unexpected problem stopped this page from loading. Retrying often clears it.',
    isRetryable: true,
  },
};

/**
 * Maps an HTTP status onto what we show.
 *
 * Anything unrecognised in the 5xx range is treated as a server fault rather
 * than falling through to `unknown` — telling someone "something went wrong"
 * when we know the server errored is worse information than we actually have.
 */
export function errorKindForStatus(status: number): ErrorKind {
  switch (status) {
    case 401:
      return 'unauthorized';
    case 403:
      return 'forbidden';
    case 404:
      return 'not_found';
    case 408:
    case 504:
      return 'server_unreachable';
    case 429:
      return 'server_busy';
    case 503:
      return 'service_down';
    default:
      return status >= 500 ? 'server_error' : 'unknown';
  }
}

/** URL segment <-> kind, so every state has a real address you can open. */
export const ERROR_SLUGS: Record<string, ErrorKind> = {
  '404': 'not_found',
  '500': 'server_error',
  '503': 'service_down',
  '403': 'forbidden',
  '401': 'unauthorized',
  'server-error': 'server_error',
  'server-busy': 'server_busy',
  'service-down': 'service_down',
  'server-unreachable': 'server_unreachable',
  maintenance: 'maintenance',
  offline: 'offline',
};
