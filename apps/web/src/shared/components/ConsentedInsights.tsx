import { Analytics } from '@vercel/analytics/react';
import { SpeedInsights } from '@vercel/speed-insights/react';
import { useAnalyticsConsent } from './StorageNotice';

/**
 * Vercel Analytics (visits) and Speed Insights (real load times), only for a
 * visitor who allowed optional analytics: the cookie notice promises they stay
 * off otherwise. Neither sets a cookie; both report to this site's own domain.
 */
export function ConsentedInsights() {
  const isAllowed = useAnalyticsConsent();
  if (!isAllowed) return null;

  return (
    <>
      <Analytics />
      <SpeedInsights />
    </>
  );
}
