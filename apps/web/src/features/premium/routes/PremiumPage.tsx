import type { MetaFunction } from 'react-router';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import type { Premium } from '@buybuild/contracts/types';
import { Card } from '@buybuild/ui/Card';
import { formatINR } from '@buybuild/utils/formatters';
import { fetchPremium } from '../../../shared/api/premium.api';
import { MembershipPanel } from '../components/MembershipPanel';
import { pageUrl, publicPageTags } from '../../../shared/lib/page-meta';

export const meta: MetaFunction = ({ matches }) =>
  publicPageTags({
    title: 'Premium — Buy N Build',
    description:
      'Buy N Build Premium is free while we launch. Nothing is charged without asking you first.',
    url: pageUrl(matches, '/premium'),
  });

type Load = { state: 'loading' } | { state: 'error' } | { state: 'ready'; premium: Premium };

/**
 * What Premium costs, and that nobody pays it yet.
 *
 * The client's launch decision (15 Dec 2026): show the prices, charge nothing
 * until people are used to the site. The price is the admin's; the free months
 * setting is not shown, because "free during launch" has no fixed end.
 *
 * It asks the server itself rather than reading the shared store, because the
 * store cannot tell "still loading" from "failed", and this page must say which.
 */
export function PremiumPage() {
  const [load, setLoad] = useState<Load>({ state: 'loading' });

  useEffect(() => {
    document.title = 'Premium — Buy N Build';
    let isCurrent = true;
    fetchPremium()
      .then((premium) => isCurrent && setLoad({ state: 'ready', premium }))
      .catch(() => isCurrent && setLoad({ state: 'error' }));
    return () => {
      isCurrent = false;
    };
  }, []);

  return (
    <div className="bg-surface min-h-screen">
      <header className="bg-gradient-to-br from-brand-ink via-teal-900 to-slate-950 text-white px-4 sm:px-6 lg:px-8 py-16">
        <div className="max-w-container-max mx-auto">
          <span className="inline-block bg-emerald-800 text-emerald-200 font-bold text-[10px] uppercase tracking-wider px-2.5 py-1 rounded-full border border-emerald-700">
            Buy N Build Premium
          </span>
          <h1 className="font-heading font-black text-3xl sm:text-5xl mt-4 max-w-3xl leading-tight">
            Everything is free while we launch.
          </h1>
          <p className="text-emerald-100/85 text-base mt-4 max-w-2xl leading-relaxed">
            Compare properties, materials and services, and contact sellers, without paying us
            anything.
          </p>
        </div>
      </header>

      <section className="max-w-container-max mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <Card className="max-w-2xl">
          <PremiumDetails load={load} />
        </Card>
      </section>
    </div>
  );
}

function PremiumDetails({ load }: { load: Load }) {
  if (load.state === 'loading') {
    return (
      <p role="status" className="text-sm font-bold text-on-surface-variant">
        Loading Premium…
      </p>
    );
  }

  if (load.state === 'error') {
    return (
      <p role="alert" className="text-sm font-bold text-error">
        We couldn’t load Premium right now. Please try again in a little while.
      </p>
    );
  }

  const { premium } = load;
  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-heading font-black text-lg text-on-surface">Premium</h2>
        {premium.isEnabled && premium.pricePaise !== null ? (
          <>
            <p className="text-on-surface-variant text-sm mt-1">
              <span className="font-heading font-black text-2xl text-on-surface tabular-nums">
                {formatINR(premium.pricePaise)}
              </span>{' '}
              a month
            </p>
            <div className="mt-4">
              <MembershipPanel
                pricePaise={premium.pricePaise}
                canBuy={premium.isPurchasable === true}
                fallback={
                  <p className="font-heading font-black text-xl text-primary">
                    Free during launch — nothing to pay
                  </p>
                }
              />
            </div>
          </>
        ) : (
          <>
            <p className="text-on-surface-variant text-sm mt-1">
              Premium isn’t on offer right now. Everything on Buy N Build is free.
            </p>
            {/* Off, but anyone already paying can still see it and cancel. */}
            <div className="mt-4 empty:hidden">
              <MembershipPanel pricePaise={null} canBuy={false} />
            </div>
          </>
        )}
      </div>

      {/* Hidden unless owners can buy it, or this person already holds one and may need to cancel. */}
      <div className="empty:hidden">
        <MembershipPanel
          plan="owner"
          pricePaise={premium.ownerPricePaise ?? null}
          canBuy={premium.isEnabled && premium.isOwnerPurchasable === true}
          intro={
            <div className="border-t border-outline-variant pt-5 mb-3">
              <h2 className="font-heading font-black text-lg text-on-surface">For owners</h2>
              {premium.ownerPricePaise != null && (
                <p className="text-on-surface-variant text-sm mt-1">
                  <span className="font-heading font-black text-2xl text-on-surface tabular-nums">
                    {formatINR(premium.ownerPricePaise)}
                  </span>{' '}
                  a month, for everything you list
                </p>
              )}
            </div>
          }
        />
      </div>

      <div className="border-t border-outline-variant pt-5">
        <h2 className="font-heading font-black text-lg text-on-surface">What you get now</h2>
        <p className="text-on-surface-variant text-sm leading-relaxed mt-1">
          Every account can see {premium.freeMonthlyReveals} contact numbers a month, free. Opening
          a number you have already seen doesn’t count again.
        </p>
        <Link
          to="/properties"
          className="text-primary font-bold text-sm mt-3 inline-block hover:underline"
        >
          Browse properties →
        </Link>
      </div>

      <p className="border-t border-outline-variant pt-5 text-on-surface-variant text-sm leading-relaxed">
        When paid features start, we will never charge you without telling you the price and asking
        you first.
      </p>
    </div>
  );
}

// Route module: the framework renders the default export for this path.
export default PremiumPage;
