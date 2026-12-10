import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Skeleton } from '@buybuild/ui/Skeleton';
import { formatINR } from '@buybuild/utils/formatters';
import { withGstPaise } from '../../../shared/lib/catalogue';
import {
  MarketplaceIcon,
  type MarketplaceIconName,
} from '../../../shared/components/MarketplaceIcon';
import type { MaterialSKU } from '../../../shared/types/materials';
import { categoryPath } from '../categories';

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

/**
 * Sections below are filled with stand-in content until the real thing exists:
 * a date on products, genuine customer reviews, written guides, an app link.
 * While this is true they carry a visible "Sample" tag, so invented quotes can
 * never be mistaken for real customers. Set it to false, with real content in
 * place, to remove every tag at once.
 */
export const SHOW_SAMPLE_TAGS = true;

function SampleBadge() {
  if (!SHOW_SAMPLE_TAGS) return null;
  return (
    <span
      data-testid="sample-badge"
      className="ml-2 align-middle rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-black uppercase tracking-wide text-amber-900"
    >
      Sample
    </span>
  );
}

interface Slide {
  id: string;
  eyebrow: string;
  title: string;
  body: string;
  cta: string;
  to: string;
  icon: MarketplaceIconName;
  tone: string;
}

const SLIDES: Slide[] = [
  {
    id: 'cement',
    eyebrow: 'Cement',
    title: 'Cement from sellers near you',
    body: 'UltraTech, ACC, Ambuja and more, priced by the sellers who deliver to your pincode.',
    cta: 'Shop cement',
    to: categoryPath('cement'),
    icon: 'brick',
    tone: 'from-slate-900 via-slate-800 to-emerald-900',
  },
  {
    id: 'compare',
    eyebrow: 'Compare sellers',
    title: 'The same product, several sellers. Pick the best price.',
    body: 'Every product page lists each seller’s price, minimum order and delivery promise side by side.',
    cta: 'Browse lowest prices',
    to: '/materials?view=all&sort=price_asc',
    icon: 'tag',
    tone: 'from-emerald-900 via-slate-900 to-slate-950',
  },
  {
    id: 'sell',
    eyebrow: 'For sellers',
    title: 'Sell building materials to buyers in your area',
    body: 'Apply once, set your pincodes and prices, and take orders from people building nearby.',
    cta: 'Become a seller',
    to: '/seller',
    icon: 'briefcase',
    tone: 'from-slate-950 via-slate-800 to-amber-900',
  },
];

const TRUST_POINTS: { icon: MarketplaceIconName; label: string }[] = [
  { icon: 'shield', label: 'Sellers verified by our team' },
  { icon: 'pin', label: 'Prices for your pincode' },
  { icon: 'truck', label: 'Delivered to your site' },
  { icon: 'lock', label: 'Delivery confirmed with a code' },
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
        <div className={`${SECTION} py-10 md:py-14 flex items-center gap-8`}>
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
              className="inline-flex items-center gap-2 rounded-xl bg-amber-400 hover:bg-amber-500 px-5 py-2.5 text-xs font-black text-slate-950 no-underline transition-colors"
            >
              {slide.cta}
              <span aria-hidden="true">→</span>
            </Link>
          </div>
          <MarketplaceIcon
            name={slide.icon}
            className="hidden md:block h-40 w-40 shrink-0 ml-auto text-white/15"
          />
        </div>

        <div className="absolute inset-x-0 bottom-3 flex items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => go(index - 1)}
            aria-label="Previous offer"
            className="h-7 w-7 rounded-full bg-white/15 text-white hover:bg-white/30 cursor-pointer"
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
              className={`h-2 rounded-full transition-all cursor-pointer ${
                position === index ? 'w-6 bg-amber-400' : 'w-2 bg-white/40'
              }`}
            />
          ))}
          <button
            type="button"
            onClick={() => go(index + 1)}
            aria-label="Next offer"
            className="h-7 w-7 rounded-full bg-white/15 text-white hover:bg-white/30 cursor-pointer"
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
          to="/support?about=Bulk%20order"
          className="inline-flex shrink-0 items-center justify-center rounded-xl bg-amber-400 hover:bg-amber-500 px-5 py-2.5 text-xs font-black text-slate-950 no-underline transition-colors"
        >
          Ask for a bulk price
        </Link>
      </div>
    </section>
  );
}

export type FeaturedItem = MaterialSKU & { sellerCount: number };

interface FeaturedProductsProps {
  items: FeaturedItem[];
  isLoading: boolean;
  error: string;
  /** Where "View all products" goes: the full, filterable listing. */
  allProductsHref: string;
  title?: string;
  subtitle?: string;
  testId?: string;
  /** Marks the row as stand-in content: see SampleBadge. */
  isSample?: boolean;
}

/** Four states, as every list here has: loading, error, empty, populated. */
export function FeaturedProducts({
  items,
  isLoading,
  error,
  allProductsHref,
  title = 'Featured products',
  subtitle = 'Popular building materials from sellers who deliver to you',
  testId = 'featured-products',
  isSample = false,
}: FeaturedProductsProps) {
  return (
    <section className={`${SECTION} py-8`} data-testid={testId}>
      <div className="flex items-end justify-between gap-4">
        <div>
          <h2 className={HEADING}>
            {title}
            {isSample && <SampleBadge />}
          </h2>
          <p className="text-xs md:text-sm text-slate-500 mt-0.5">{subtitle}</p>
        </div>
        <Link to={allProductsHref} className="text-xs font-bold text-emerald-800 hover:underline">
          View all products
        </Link>
      </div>

      <div className="mt-4 grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4">
        {isLoading ? (
          Array.from({ length: 4 }, (_, position) => (
            <Skeleton key={position} className="h-64 rounded-2xl" />
          ))
        ) : error ? (
          <p role="alert" className="col-span-full text-sm font-bold text-red-700">
            {error}
          </p>
        ) : items.length === 0 ? (
          <p className="col-span-full text-sm text-slate-500">
            No products to show for this pincode yet. Try another place from the header.
          </p>
        ) : (
          items.map((item) => (
            <Link
              key={item.id}
              to={`/materials/${item.id}`}
              className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white no-underline shadow-sm transition hover:shadow-md"
            >
              <div className="flex h-36 items-center justify-center bg-slate-100">
                {item.imageUrl ? (
                  <img
                    src={item.imageUrl}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    className="max-h-32 object-contain group-hover:scale-105 transition-transform"
                  />
                ) : (
                  <span
                    aria-hidden
                    className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-200/70 font-heading text-2xl font-black text-slate-500"
                  >
                    {item.name.trim().charAt(0).toUpperCase()}
                  </span>
                )}
              </div>
              <div className="flex flex-1 flex-col gap-1 p-3">
                <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                  {item.brand === 'Unbranded' ? item.category : item.brand}
                </span>
                <span className="text-sm font-bold text-slate-900 leading-snug line-clamp-2">
                  {item.name}
                </span>
                <span className="mt-auto pt-2 text-base font-black text-slate-900">
                  {item.pricePaise === null ? (
                    'Price on request'
                  ) : (
                    <>
                      {item.sellerCount > 1 && (
                        <span className="mr-1 text-xs font-bold text-slate-500">from</span>
                      )}
                      {formatINR(withGstPaise(item.pricePaise, item.gstRateBp))}
                      <span className="ml-1 whitespace-nowrap text-xs font-bold text-slate-500">incl. GST</span>
                    </>
                  )}
                </span>
                {item.sellerCount > 1 && (
                  <span className="text-[11px] font-bold text-emerald-800">
                    {item.sellerCount} sellers · compare prices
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

interface BrandGridProps {
  brands: readonly { slug: string; name: string }[];
}

/** Each tile opens the listing already filtered to that brand, in the URL. */
export function BrandGrid({ brands }: BrandGridProps) {
  return (
    <section className="bg-white border-y border-slate-200" data-testid="brand-grid">
      <div className={`${SECTION} py-8`}>
        <h2 className={HEADING}>Shop by brand</h2>
        <p className="text-xs md:text-sm text-slate-500 mt-0.5">
          Trusted building-material brands, sold by local sellers
        </p>
        <ul className="mt-4 grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-3">
          {brands.map((brand) => (
            <li key={brand.slug}>
              <Link
                to={`/materials?brand=${brand.slug}`}
                className="flex h-full flex-col items-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-center no-underline transition hover:border-slate-400 hover:bg-white hover:shadow-sm"
              >
                <span
                  aria-hidden
                  className="flex h-11 w-11 items-center justify-center rounded-full bg-white border border-slate-200 font-heading text-base font-black text-slate-700"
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

const STEPS: { icon: MarketplaceIconName; title: string; body: string }[] = [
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
    body: 'Each seller prepares their own items and sends them out for delivery.',
  },
  {
    icon: 'lock',
    title: 'Confirm with a code',
    body: 'Share your delivery code at the door so the handover is on record.',
  },
];

export function HowItWorks() {
  return (
    <section className={`${SECTION} py-8`} data-testid="how-it-works">
      <h2 className={HEADING}>How it works</h2>
      <p className="text-xs md:text-sm text-slate-500 mt-0.5">
        From browsing to your site in five steps
      </p>
      <ol className="mt-4 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-3">
        {STEPS.map((step, position) => (
          <li key={step.title} className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex items-center gap-2">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-50 text-emerald-800">
                <MarketplaceIcon name={step.icon} className="h-5 w-5" />
              </span>
              <span className="text-[11px] font-black uppercase tracking-widest text-slate-400">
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
    body: 'Prices come from sellers who deliver to your pincode, not from a national list.',
  },
  {
    icon: 'file',
    title: 'Prices include GST',
    body: 'Each item carries its own GST rate, and checkout lists the GST on your order.',
  },
  {
    icon: 'headset',
    title: 'A team to ask',
    body: 'Questions about an order or a product go to a support desk, not a dead end.',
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
            Reach people building near you. Apply, set the pincodes you deliver to, and add your
            prices to products already in the catalogue.
          </p>
        </div>
        <Link
          to="/seller"
          className="inline-flex shrink-0 items-center justify-center rounded-xl bg-amber-400 hover:bg-amber-500 px-5 py-2.5 text-xs font-black text-slate-950 no-underline transition-colors"
        >
          Become a seller
        </Link>
      </div>
    </section>
  );
}

/**
 * Products have no "date added" yet, so this row is the shelf in its default
 * order and says so. It becomes the genuine article when the API sorts by date.
 */
export function NewArrivals(
  props: Omit<FeaturedProductsProps, 'title' | 'subtitle' | 'testId' | 'isSample'>,
) {
  return (
    <FeaturedProducts
      {...props}
      title="New arrivals"
      subtitle="Fresh additions to the catalogue for your pincode"
      testId="new-arrivals"
      isSample
    />
  );
}

// ---------------------------------------------------------------------------
// Stand-in content. Replace these three lists with real content, then set
// SHOW_SAMPLE_TAGS to false.
// ---------------------------------------------------------------------------

const SAMPLE_TESTIMONIALS = [
  {
    quote:
      'Seeing three sellers’ prices for the same cement on one page saved me a phone call to each of them.',
    name: 'Sample customer',
    role: 'Home builder, Hubballi',
  },
  {
    quote:
      'I filled one cart with cement and paint and checked out once. Each seller delivered their own part.',
    name: 'Sample customer',
    role: 'Contractor, Dharwad',
  },
  {
    quote:
      'The delivery code at the door meant there was no argument later about what was handed over.',
    name: 'Sample customer',
    role: 'Site supervisor, Belagavi',
  },
] as const;

export function Testimonials() {
  return (
    <section className={`${SECTION} py-8`} data-testid="testimonials">
      <h2 className={HEADING}>
        What builders say
        <SampleBadge />
      </h2>
      <p className="text-xs md:text-sm text-slate-500 mt-0.5">
        Homeowners and contractors who buy their materials here
      </p>
      <ul className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-4">
        {SAMPLE_TESTIMONIALS.map((entry) => (
          <li
            key={entry.quote}
            className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5"
          >
            <blockquote className="text-sm text-slate-700 leading-relaxed">
              “{entry.quote}”
            </blockquote>
            <div className="mt-4 flex items-center gap-3">
              <span
                aria-hidden
                className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-sm font-black text-slate-500"
              >
                {entry.name.charAt(0)}
              </span>
              <span>
                <span className="block text-xs font-black text-slate-900">{entry.name}</span>
                <span className="block text-[11px] text-slate-500">{entry.role}</span>
              </span>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

const SAMPLE_GUIDES = [
  {
    tag: 'Cement',
    title: 'OPC or PPC: which cement for which job?',
    excerpt:
      'OPC gains strength quickly and suits structural work. PPC cures slower and resists chemical attack, which is why it is common for plastering and masonry.',
  },
  {
    tag: 'Steel',
    title: 'How to check TMT bars before you accept a delivery',
    excerpt:
      'Look for the grade and brand embossed along the bar, a consistent rib pattern, and a mill test certificate that matches the batch.',
  },
  {
    tag: 'Tiles',
    title: 'How much tile to order, and why to add a margin',
    excerpt:
      'Measure the floor, add roughly a tenth for cuts and breakage, and buy everything from one batch so the shade matches.',
  },
] as const;

/** Cards, not links: there are no guide pages to open yet. */
export function BuyingGuides() {
  return (
    <section className="bg-white border-y border-slate-200" data-testid="buying-guides">
      <div className={`${SECTION} py-8`}>
        <h2 className={HEADING}>
          Buying guides
          <SampleBadge />
        </h2>
        <p className="text-xs md:text-sm text-slate-500 mt-0.5">
          Plain advice for choosing and checking building materials
        </p>
        <ul className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-4">
          {SAMPLE_GUIDES.map((guide) => (
            <li
              key={guide.title}
              className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-slate-50"
            >
              <div className="flex h-28 items-center justify-center bg-gradient-to-br from-slate-200 to-slate-300">
                <span className="rounded-full bg-white/80 px-3 py-1 text-[11px] font-black uppercase tracking-widest text-slate-600">
                  {guide.tag}
                </span>
              </div>
              <div className="flex flex-1 flex-col gap-2 p-4">
                <h3 className="text-sm font-black text-slate-900 leading-snug">{guide.title}</h3>
                <p className="text-xs text-slate-600 leading-relaxed">{guide.excerpt}</p>
                <span className="mt-auto pt-2 text-[11px] font-bold text-slate-400">
                  Coming soon
                </span>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/** No store link yet, so the buttons say so instead of going nowhere. */
export function AppBand() {
  return (
    <section className={`${SECTION} py-8`} data-testid="app-band">
      <div className="rounded-3xl border border-slate-200 bg-white p-6 md:p-8 flex flex-col md:flex-row md:items-center justify-between gap-5">
        <div className="flex items-start gap-4">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-slate-900 text-white">
            <MarketplaceIcon name="mobile" className="h-6 w-6" />
          </span>
          <div>
            <h2 className={HEADING}>
              Get the Buy N Build app
              <SampleBadge />
            </h2>
            <p className="mt-1 text-sm text-slate-600 max-w-xl">
              Order materials, follow your delivery and keep every order in your pocket. Android
              first.
            </p>
          </div>
        </div>
        <button
          type="button"
          disabled
          className="shrink-0 rounded-xl bg-slate-200 px-5 py-2.5 text-xs font-black text-slate-500 cursor-not-allowed"
        >
          Coming soon to Android
        </button>
      </div>
    </section>
  );
}
