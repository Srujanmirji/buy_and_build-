import { Link } from 'react-router';
import { Button } from '@buybuild/ui/Button';
import { usePremium } from '../../../lib/premium.client';
import { formatINR } from '../../../lib/formatters';

export function PremiumBanner() {
  const premium = usePremium();

  // Renders nothing at all while loading, on failure, or when membership is
  // switched off — the whole section, not a section with the price removed.
  if (premium === null || !premium.isEnabled || premium.pricePaise === null) return null;

  const priceLabel = `${formatINR(premium.pricePaise)}/month`;
  const hasFreeMonths = (premium.freeTrialMonths ?? 0) > 0;

  return (
    <section className="py-20 px-4 sm:px-6 lg:px-8 bg-brand-ink text-white overflow-hidden">
      <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
        {/* Left Side Copy */}
        <div className="lg:col-span-7 space-y-6">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-400 font-extrabold text-xs tracking-wider uppercase">
            <span>👑</span>
            <span>BUY &amp; BUILD PREMIUM</span>
          </div>

          <h2 className="font-heading font-black text-4xl sm:text-5xl lg:text-6xl text-white tracking-tight leading-[1.15]">
            Unlock everything.
            <br />
            <span className="text-amber-400">Save more. Build smarter.</span>
          </h2>

          <p className="text-slate-300 text-sm sm:text-base leading-relaxed max-w-xl">
            Get full contact details, exclusive discounts on materials, priority support and early
            access to the best deals on the platform.
          </p>

          {hasFreeMonths && (
            <p className="text-amber-400 text-sm font-bold">
              Free for your first {premium.freeTrialMonths} months, then {priceLabel}.
            </p>
          )}

          <div className="flex flex-wrap items-center gap-4 pt-2">
            <Link to="/account">
              <Button
                variant="primary"
                size="lg"
                className="bg-amber-500 hover:bg-amber-600 text-brand-ink font-black border-none px-8 py-3.5 shadow-lg"
              >
                {hasFreeMonths ? `Get Premium — free for ${premium.freeTrialMonths} months` : `Get Premium — ${priceLabel}`}
              </Button>
            </Link>

            <Link
              to="/account"
              className="text-sm font-bold text-slate-300 hover:text-white flex items-center gap-1.5 px-3 py-2"
            >
              <span>View all plans</span>
              <span>→</span>
            </Link>
          </div>
        </div>

        {/* Right Side 2x2 Feature Grid */}
        <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Card 1 */}
          <div className="bg-slate-800/60 border border-slate-700/80 p-5 rounded-2xl space-y-2 backdrop-blur-sm">
            <div className="text-amber-400 text-xl font-bold">👥</div>
            <h3 className="font-bold text-xs uppercase tracking-wider text-slate-200">
              FULL CONTACT ACCESS
            </h3>
            <p className="text-xs text-slate-400 leading-normal">
              Property owners and service providers
            </p>
          </div>

          {/* Card 2 */}
          <div className="bg-slate-800/60 border border-slate-700/80 p-5 rounded-2xl space-y-2 backdrop-blur-sm">
            <div className="text-amber-400 text-xl font-bold">%</div>
            <h3 className="font-bold text-xs uppercase tracking-wider text-slate-200">
              MATERIAL DISCOUNTS
            </h3>
            <p className="text-xs text-slate-400 leading-normal">On every order, all categories</p>
          </div>

          {/* Card 3 */}
          <div className="bg-slate-800/60 border border-slate-700/80 p-5 rounded-2xl space-y-2 backdrop-blur-sm">
            <div className="text-amber-400 text-xl font-bold">🎧</div>
            <h3 className="font-bold text-xs uppercase tracking-wider text-slate-200">
              PRIORITY SUPPORT
            </h3>
            <p className="text-xs text-slate-400 leading-normal">Dedicated response line</p>
          </div>

          {/* Card 4 */}
          <div className="bg-slate-800/60 border border-slate-700/80 p-5 rounded-2xl space-y-2 backdrop-blur-sm">
            <div className="text-amber-400 text-xl font-bold">⚡</div>
            <h3 className="font-bold text-xs uppercase tracking-wider text-slate-200">
              EARLY ACCESS
            </h3>
            <p className="text-xs text-slate-400 leading-normal">
              New listings before general release
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
