import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Skeleton } from '@buybuild/ui/Skeleton';
import { formatINRRange } from '@buybuild/utils/formatters';
import {
  MarketplaceIcon,
  type MarketplaceIconName,
} from '../../../shared/components/MarketplaceIcon';
import type { MaterialSKU } from '../../../shared/types/materials';
import { ICON_TIP } from '../../../shared/lib/icon-tip';
import { categoryPath, findMaterialCategory } from '../categories';
import { ProductPicture } from '../../../shared/components/MaterialArt';
import { photoAt, photoSrcSet } from '../../../shared/lib/photo-size';
import { useIsOrderingOpen } from '../../../shared/hooks/use-materials-ordering';

/**
 * The sections of the materials home page, in the order a buyer meets them:
 * a promotional banner, the bulk-buying call, featured products, brands, how
 * ordering works, why buy here, and the call to sell.
 *
 * Everything here says only what the platform does. There is no invented
 * discount, no stock photograph passed off as a customer and no counter of
 * orders served: a storefront that promises what checkout cannot keep is worse
 * than a plain one.
 */

const SECTION = 'max-w-7xl mx-auto px-4 md:px-8';
const HEADING = 'font-heading font-black text-lg md:text-xl text-slate-900';

interface Slide {
  id: string;
  eyebrow: string;
  title: string;
  body: string;
  cta: string;
  to: string;
  /** Three categories, their photos shown as a little collage beside the words. */
  art: [string, string, string];
  tone: string;
}

const SLIDES: Slide[] = [
  {
    id: 'cement',
    eyebrow: 'Cement',
    title: 'Cement from sellers near you',
    body: 'UltraTech, ACC, Ambuja and more, from the sellers who serve your pincode.',
    cta: 'Shop cement',
    to: categoryPath('cement'),
    art: ['cement', 'walling', 'steel'],
    tone: 'from-slate-900 via-slate-800 to-emerald-900',
  },
  {
    id: 'compare',
    eyebrow: 'Compare sellers',
    title: 'One enquiry, several sellers. Compare their quotes.',
    body: 'See a price range for every product, then ask up to five sellers near you at once. They call you back.',
    cta: 'Browse all products',
    to: '/materials?view=all',
    art: ['paints', 'plumbing', 'electrical'],
    tone: 'from-emerald-900 via-slate-900 to-slate-950',
  },
  {
    id: 'sell',
    eyebrow: 'For sellers',
    title: 'Sell building materials to buyers in your area',
    body: 'Apply once, set your pincodes and prices, and hear from people building nearby.',
    cta: 'Become a seller',
    to: '/seller',
    art: ['plywood', 'tiles', 'hardware'],
    tone: 'from-slate-950 via-slate-800 to-amber-900',
  },
];

const TRUST_POINTS: { icon: MarketplaceIconName; label: string }[] = [
  { icon: 'shield', label: 'Sellers verified by our team' },
  { icon: 'pin', label: 'Price ranges for your pincode' },
  { icon: 'message', label: 'Enquire with up to five sellers' },
  { icon: 'phone', label: 'Sellers call you back' },
];

/** The banner: a few slides that turn on their own and stop when touched. */
export function StorefrontHero() {
  const [index, setIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  useEffect(() => {
    // Someone who has asked their device for less motion gets no auto-advance.
    if (isPaused || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const timer = window.setInterval(() => setIndex((i) => (i + 1) % SLIDES.length), 6000);
    return () => window.clearInterval(timer);
  }, [isPaused]);

  const slide = SLIDES[index] ?? SLIDES[0]!;
  const go = (next: number) => setIndex((next + SLIDES.length) % SLIDES.length);

  return (
    <section
      aria-roledescription="carousel"
      aria-label="Offers"
      data-testid="storefront-hero"
      className="bg-white"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocus={() => setIsPaused(true)}
      onBlur={() => setIsPaused(false)}
    >
      <div className={`relative overflow-hidden text-white bg-gradient-to-br ${slide.tone}`}>
        <div className={`${SECTION} pt-10 pb-16 md:pt-14 md:pb-16 flex items-center gap-8`}>
          <div className="max-w-2xl space-y-3" aria-live="polite">
            <p className="text-[11px] font-black uppercase tracking-widest text-amber-300">
              {slide.eyebrow}
            </p>
            <h2 className="font-heading font-black text-2xl md:text-4xl leading-tight">
              {slide.title}
            </h2>
            <p className="text-sm md:text-base text-slate-200 leading-relaxed">{slide.body}</p>
            <Link
              to={slide.to}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-amber-400 hover:bg-amber-500 px-5 py-2.5 text-xs font-black text-slate-950 no-underline transition-colors"
            >
              {slide.cta}
              <span aria-hidden="true">→</span>
            </Link>
          </div>
          <div aria-hidden className="relative hidden md:block h-56 w-80 shrink-0 ml-auto">
            <div className="absolute inset-6 rounded-full bg-[#F9F9F9]/10 blur-2xl" />
            {slide.art.map((category, position) => (
              <div
                key={`${slide.id}-${category}`}
                className={`absolute flex items-center justify-center overflow-hidden rounded-3xl bg-white shadow-2xl ring-1 dark:bg-[#F9F9F9] ring-[#F9F9F9]/40 transition-transform duration-500 ${
                  [
                    'left-0 top-10 h-32 w-32 -rotate-6',
                    'left-24 top-0 z-10 h-40 w-40 rotate-2',
                    'right-0 top-16 h-32 w-32 rotate-6',
                  ][position]
                }`}
              >
                <ProductPicture
                  src={findMaterialCategory(category)?.photo}
                  category={category}
                  className="h-full w-full object-cover"
                  artClassName="h-4/5 w-4/5"
                />
              </div>
            ))}
          </div>
        </div>

        <div className="absolute inset-x-0 bottom-1 flex items-center justify-center gap-1">
          <button
            type="button"
            onClick={() => go(index - 1)}
            aria-label="Previous offer"
            data-tip="Previous offer"
            // Above the arrow: the banner clips whatever hangs below it.
            className={`relative h-11 w-11 rounded-full bg-[#F9F9F9]/15 text-white hover:bg-[#F9F9F9]/30 cursor-pointer ${ICON_TIP} after:!bottom-full after:!top-auto after:!mb-1 after:!mt-0`}
          >
            ‹
          </button>
          {SLIDES.map((entry, position) => (
            <button
              key={entry.id}
              type="button"
              onClick={() => setIndex(position)}
              aria-label={`Show offer ${position + 1} of ${SLIDES.length}`}
              aria-current={position === index ? 'true' : undefined}
              className="flex h-11 min-w-8 items-center justify-center cursor-pointer"
            >
              <span
                aria-hidden="true"
                className={`h-2 rounded-full transition-all ${
                  position === index ? 'w-6 bg-amber-400' : 'w-2 bg-[#F9F9F9]/40'
                }`}
              />
            </button>
          ))}
          <button
            type="button"
            onClick={() => go(index + 1)}
            aria-label="Next offer"
            data-tip="Next offer"
            // Above the arrow: the banner clips whatever hangs below it.
            className={`relative h-11 w-11 rounded-full bg-[#F9F9F9]/15 text-white hover:bg-[#F9F9F9]/30 cursor-pointer ${ICON_TIP} after:!bottom-full after:!top-auto after:!mb-1 after:!mt-0`}
          >
            ›
          </button>
        </div>
      </div>

      <ul className={`${SECTION} grid grid-cols-2 md:grid-cols-4 gap-3 py-4`}>
        {TRUST_POINTS.map((point) => (
          <li
            key={point.label}
            className="flex items-center gap-2 text-xs font-bold text-slate-700"
          >
            <MarketplaceIcon name={point.icon} className="h-5 w-5 shrink-0 text-emerald-700" />
            {point.label}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** For the buyer with a big site: asking is the honest action, so it goes to the support desk. */
export function BulkStrip() {
  return (
    <section className="bg-slate-900 text-white" data-testid="bulk-strip">
      <div
        className={`${SECTION} py-6 flex flex-col md:flex-row md:items-center justify-between gap-4`}
      >
        <div>
          <h2 className="font-heading font-black text-lg md:text-xl">
            Buying for a big site? Ask for a bulk price.
          </h2>
          <p className="text-xs md:text-sm text-slate-300 mt-1">
            Tell us what you need and where it is going, and our team will get back to you.
          </p>
        </div>
        <Link
          to="/support?about=Bulk%20order#ticket"
          className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl bg-amber-400 hover:bg-amber-500 px-5 py-2.5 text-xs font-black text-slate-950 no-underline transition-colors"
        >
          Ask for a bulk price
        </Link>
      </div>
    </section>
  );
}

export type FeaturedItem = MaterialSKU & { sellerCount: number; moreOptions?: number };

interface FeaturedProductsProps {
  items: FeaturedItem[];
  isLoading: boolean;
  error: string;
  /** Where "View all products" goes: the full, filterable listing. */
  allProductsHref: string;
  onRetry: () => void;
}

/** Four states, as every list here has: loading, error, empty, populated. */
export function FeaturedProducts({
  items,
  isLoading,
  error,
  onRetry,
  allProductsHref,
}: FeaturedProductsProps) {
  return (
    <section className={`${SECTION} py-8`} data-testid="featured-products">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h2 className={HEADING}>Featured products</h2>
          {items.some((item) => item.sellerCount > 0) && (
            <p className="text-xs md:text-sm text-slate-600 mt-0.5">
              Popular building materials from sellers who serve your pincode
            </p>
          )}
        </div>
        <Link to={allProductsHref} className="text-xs font-bold text-emerald-800 hover:underline">
          View all products
        </Link>
      </div>

      {/* --column caps the columns; the rem minimum makes fewer of them when the text is enlarged. */}
      <div className="mt-4 grid grid-cols-[repeat(auto-fill,minmax(min(100%,max(8rem,var(--column))),1fr))] gap-3 [--column:34%] md:gap-4 md:[--column:21%]">
        {isLoading ? (
          Array.from({ length: 4 }, (_, position) => (
            <Skeleton key={position} className="h-64 rounded-2xl" />
          ))
        ) : error ? (
          <div role="alert" className="col-span-full text-sm font-bold text-red-700">
            <p>{error}</p>
            <button type="button" onClick={onRetry} className="min-h-11 text-emerald-800 underline cursor-pointer">
              Try again
            </button>
          </div>
        ) : items.length === 0 ? (
          <div className="col-span-full text-sm text-slate-600">
            <p>No products to show for this pincode yet. Try another place from the header.</p>
            <Link
              to="/support?about=a%20material%20I%20could%20not%20find#ticket"
              className="inline-flex min-h-11 items-center font-bold text-emerald-800 underline"
            >
              Ask our team
            </Link>
          </div>
        ) : (
          items.map((item) => (
            <Link
              key={item.id}
              to={`/materials/${item.id}`}
              className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white no-underline shadow-sm transition hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-lg"
            >
              <div className="relative flex h-48 items-center justify-center overflow-hidden bg-[#ffffff]">
                {item.sellerCount > 1 && (
                  <span className="absolute left-2 top-2 z-10 rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-black text-emerald-800 shadow-sm">
                    {item.sellerCount} sellers
                  </span>
                )}
                <ProductPicture
                  src={photoAt(item.imageUrl, 480)}
                  srcSet={photoSrcSet(item.imageUrl)}
                  sizes="(min-width: 1280px) 292px, (min-width: 768px) calc(25vw - 28px), 192px"
                  category={item.category}
                  className="h-full w-full object-contain outline-none transition-transform duration-300 group-hover:scale-105"
                  artClassName="h-32 w-32 transition-transform duration-300 group-hover:scale-105"
                />
              </div>
              <div className="flex flex-1 flex-col gap-1 p-3">
                <span className="text-[10px] font-black uppercase tracking-widest text-slate-600">
                  {item.brand === 'Unbranded' ? item.category : item.brand}
                </span>
                <span className="text-sm font-bold text-slate-900 leading-snug line-clamp-2">
                  {item.name}
                </span>
                {item.moreOptions ? (
                  <span className="mt-1 text-[11px] font-bold text-[var(--color-accent)]" data-testid="more-options">
                    +{item.moreOptions} more
                  </span>
                ) : null}
                <span className="mt-auto flex items-end justify-between gap-2 pt-2">
                  <span className="text-base font-black text-slate-900">
                    {/* A range, never one seller's exact price. */}
                    {item.priceRange ? (
                      <>
                        {formatINRRange(item.priceRange)}
                        <span className="ml-0.5 text-[11px] font-semibold text-slate-600">
                          /{item.unit} incl. GST
                        </span>
                      </>
                    ) : (
                      'Price on request'
                    )}
                  </span>
                  <span
                    aria-hidden
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary-fixed text-[var(--color-accent)] transition-colors group-hover:bg-[var(--color-accent)] group-hover:text-white"
                  >
                    →
                  </span>
                </span>
                {item.sellerCount > 1 && (
                  <span className="text-[11px] font-bold text-emerald-800">
                    {item.sellerCount} sellers near you
                  </span>
                )}
              </div>
            </Link>
          ))
        )}
      </div>
    </section>
  );
}

/** A tint per brand, picked from the name so a brand keeps its colour between visits. */
const BRAND_TINTS = [
  'from-[#004E72] to-[#092634]',
  'from-[#092634] to-[#1F6A8C]',
  'from-[#C6421B] to-[#FF6E42]',
  'from-[#304B57] to-[#004E72]',
] as const;

export function tintFor(name: string) {
  let hash = 0;
  for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return BRAND_TINTS[hash % BRAND_TINTS.length]!;
}

interface BrandGridProps {
  brands: readonly { slug: string; name: string }[];
}

/** Each tile opens the listing already filtered to that brand, in the URL. */
export function BrandGrid({ brands }: BrandGridProps) {
  return (
    <section className="bg-white border-y border-slate-200" data-testid="brand-grid">
      <div className={`${SECTION} py-8`}>
        <h2 className={HEADING}>Shop by brand</h2>
        <p className="text-xs md:text-sm text-slate-600 mt-0.5">
          Trusted building-material brands, sold by local sellers
        </p>
        <ul className="mt-4 grid grid-cols-[repeat(auto-fill,minmax(min(100%,max(5rem,var(--column))),1fr))] gap-3 [--column:26%] sm:[--column:21%] md:[--column:15%]">
          {brands.map((brand) => (
            <li key={brand.slug}>
              <Link
                to={`/materials?brand=${brand.slug}`}
                className="flex h-full flex-col items-center gap-2 rounded-2xl border border-slate-200 bg-white p-4 text-center no-underline transition hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md"
              >
                <span
                  aria-hidden
                  className={`flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br ${tintFor(brand.name)} font-heading text-lg font-black text-white shadow-sm`}
                >
                  {brand.name.charAt(0)}
                </span>
                <span className="text-xs font-bold text-slate-800">{brand.name}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

const ORDER_STEPS: { icon: MarketplaceIconName; title: string; body: string }[] = [
  {
    icon: 'pin',
    title: 'Choose your place',
    body: 'Sellers, prices and stock follow your pincode, so you only see what can reach you.',
  },
  {
    icon: 'search',
    title: 'Compare and add',
    body: 'See every seller’s price for a product, pick one and add it to your cart.',
  },
  {
    icon: 'card',
    title: 'Check out once',
    body: 'One form for the whole cart. Items from different sellers become separate orders.',
  },
  {
    icon: 'truck',
    title: 'Sent to your site',
    body: 'Each seller prepares their own items for delivery.',
  },
  {
    icon: 'lock',
    title: 'Confirm with a code',
    body: 'Share your delivery code at the door so the handover is on record.',
  },
];

/** While ordering is off: browse, enquire, get a call back. */
const ENQUIRY_STEPS: { icon: MarketplaceIconName; title: string; body: string }[] = [
  {
    icon: 'pin',
    title: 'Choose your place',
    body: 'Sellers and price ranges follow your pincode, so you only see who can reach you.',
  },
  {
    icon: 'search',
    title: 'Compare ranges',
    body: 'Each product shows the range sellers near you charge for it, lowest to highest.',
  },
  {
    icon: 'message',
    title: 'Ask for a price',
    body: 'Add up to 20 products to your list, pick up to five shops and send once.',
  },
  {
    icon: 'phone',
    title: 'Get a call back',
    body: 'The sellers you picked get your name and number and call you with their price.',
  },
];

export function HowItWorks() {
  const isOrdering = useIsOrderingOpen();
  const steps = isOrdering ? ORDER_STEPS : ENQUIRY_STEPS;
  return (
    <section className={`${SECTION} py-8`} data-testid="how-it-works">
      <h2 className={HEADING}>How it works</h2>
      <p className="text-xs md:text-sm text-slate-600 mt-0.5">
        {isOrdering ? 'From browsing to your site in five steps' : 'From browsing to a seller’s call in four steps'}
      </p>
      <ol
        className={`mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3 ${steps.length === 5 ? 'md:grid-cols-5' : 'md:grid-cols-4'}`}
      >
        {steps.map((step, position) => (
          <li key={step.title} className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex items-center gap-2">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-50 text-emerald-800">
                <MarketplaceIcon name={step.icon} className="h-5 w-5" />
              </span>
              <span className="text-[11px] font-black uppercase tracking-widest text-slate-600">
                Step {position + 1}
              </span>
            </div>
            <h3 className="mt-3 text-sm font-black text-slate-900">{step.title}</h3>
            <p className="mt-1 text-xs text-slate-600 leading-relaxed">{step.body}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

const REASONS: { icon: MarketplaceIconName; title: string; body: string }[] = [
  {
    icon: 'shield',
    title: 'Verified sellers',
    body: 'Every seller’s documents are reviewed by our team before they can list anything.',
  },
  {
    icon: 'rupee',
    title: 'Local prices',
    body: 'Price ranges come from sellers who serve your pincode, not from a national list.',
  },
  {
    icon: 'file',
    title: 'Prices include GST',
    body: 'Every price range includes the item’s GST, so a seller’s quote is compared like for like.',
  },
  {
    icon: 'headset',
    title: 'A team to ask',
    body: 'Questions about a product or a seller go to a support desk, not a dead end.',
  },
];

export function WhyBuyHere() {
  return (
    <section className="bg-white border-y border-slate-200" data-testid="why-buy-here">
      <div className={`${SECTION} py-8`}>
        <h2 className={HEADING}>Why buy on Buy N Build</h2>
        <ul className="mt-4 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
          {REASONS.map((reason) => (
            <li key={reason.title} className="flex gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-800">
                <MarketplaceIcon name={reason.icon} className="h-5 w-5" />
              </span>
              <div>
                <h3 className="text-sm font-black text-slate-900">{reason.title}</h3>
                <p className="mt-0.5 text-xs text-slate-600 leading-relaxed">{reason.body}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export function SellerBand() {
  return (
    <section className={`${SECTION} py-8`} data-testid="seller-band">
      <div className="rounded-3xl bg-gradient-to-br from-slate-900 to-emerald-900 p-6 md:p-8 text-white flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="font-heading font-black text-xl md:text-2xl">
            Sell building materials on Buy N Build
          </h2>
          <p className="mt-1 text-sm text-slate-200 max-w-xl">
            Reach people building near you. Apply, set the pincodes you serve, and add your
            prices to products already in the catalogue.
          </p>
        </div>
        <Link
          to="/seller"
          className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl bg-amber-400 hover:bg-amber-500 px-5 py-2.5 text-xs font-black text-slate-950 no-underline transition-colors"
        >
          Become a seller
        </Link>
      </div>
    </section>
  );
}
