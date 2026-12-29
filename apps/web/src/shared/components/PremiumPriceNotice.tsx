import { useState } from 'react';
import { acknowledgePremiumNotice, usePremium } from '../api/premium.api';
import { formatINR } from '@buybuild/utils/formatters';
import { MarketplaceIcon } from './MarketplaceIcon';

/**
 * Tells a signed-in member that membership now costs something different.
 *
 * Whether it has been seen lives on the account, not in this browser, so
 * dismissing it on a phone does not bring it back on a laptop. The server
 * decides whether there is anything to show — this only renders what it sends
 * and reports the dismissal back.
 *
 * Only a genuinely different price raises it. Switching membership off and on,
 * or editing the free months, does not, because a notice that fires on every
 * unrelated edit is one people learn to ignore.
 */
export function PremiumPriceNotice() {
  const premium = usePremium();
  const [isDismissed, setIsDismissed] = useState(false);

  const notice = premium?.priceNotice ?? null;
  if (notice === null || isDismissed) return null;

  const hasRisen = notice.pricePaise > notice.previousPricePaise;

  const dismiss = () => {
    setIsDismissed(true);
    // Nothing to retry if this fails — the notice simply appears once more.
    void acknowledgePremiumNotice();
  };

  return (
    <div
      role="status"
      data-testid="premium-price-notice"
      className="bg-amber-50 border-b border-amber-200 px-4 py-3"
    >
      <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs sm:text-sm font-bold text-amber-900">
          <MarketplaceIcon name="crown" className="h-4 w-4 shrink-0" /> Premium membership has {hasRisen ? 'gone up' : 'come down'}{' '}
          from {formatINR(notice.previousPricePaise)} to {formatINR(notice.pricePaise)} per month.
        </p>
        <button
          type="button"
          onClick={dismiss}
          className="min-h-11 min-w-11 text-[11px] font-black uppercase tracking-wider text-amber-900 hover:text-amber-950 bg-transparent border-none cursor-pointer px-2 py-1"
        >
          Got it
        </button>
      </div>
    </div>
  );
}
