import { useEffect, useMemo, useState } from 'react';
import { useSelectedPlace } from '../../lib/locationStore';
import { Link, Navigate, useParams } from 'react-router';
import { formatINR } from '../../lib/formatters';
import { fetchCatalogue } from '../orders/orders.client';
import { groupByProduct } from './grouping';
import { isBuyable } from './types';
import { addToCart } from '../../lib/cartStore';
import { toMaterialSKU } from './catalogue';
import type { MaterialSKU } from './types';

interface IconProps {
  className?: string;
}

function CheckIcon({ className = 'h-4 w-4' }: IconProps) {
  return (
    <svg aria-hidden="true" className={className} fill="none" viewBox="0 0 24 24">
      <path
        d="m5 12.5 4.2 4.2L19 7"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.8"
      />
    </svg>
  );
}

function ShieldIcon({ className = 'h-5 w-5' }: IconProps) {
  return (
    <svg aria-hidden="true" className={className} fill="none" viewBox="0 0 24 24">
      <path
        d="M12 3 5.5 5.8v5.4c0 4.4 2.7 7.8 6.5 9.8 3.8-2 6.5-5.4 6.5-9.8V5.8L12 3Z"
        stroke="currentColor"
        strokeLinejoin="round"
        strokeWidth="1.8"
      />
      <path
        d="m9.3 12 1.8 1.8 3.8-4"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.8"
      />
    </svg>
  );
}

const CATEGORY_APPLICATIONS: Record<MaterialSKU['category'], string[]> = {
  Cement: [
    'Residential and commercial buildings',
    'Foundations and footings',
    'RCC structures and columns',
    'Plastering and masonry works',
    'Precast concrete',
    'Bridges and flyovers',
  ],
  Steel: ['RCC reinforcement', 'Foundations', 'Columns and beams', 'Infrastructure works'],
  Plywood: ['Kitchen cabinetry', 'Wardrobes', 'Furniture', 'Moisture-prone interiors'],
  Paints: ['Exterior walls', 'Weather protection', 'Concrete surfaces', 'Masonry finishes'],
  Electrical: ['Residential wiring', 'Commercial wiring', 'Concealed conduits', 'Panel connections'],
  Plumbing: ['Underground drainage', 'Waste-water lines', 'Residential plumbing', 'Commercial sites'],
  Hardware: ['Metal fabrication', 'Tile cutting', 'Site maintenance', 'Workshop use'],
  'Kitchen & Bath': ['Modular kitchens', 'Utility areas', 'Renovations', 'New construction'],
};

function getSpecifications(product: MaterialSKU) {
  if (product.id === 'mat-101') {
    return [
      ['Product name', product.name],
      ['Grade', 'OPC 53'],
      ['Net quantity', '50 kg'],
      ['Standard', 'IS 12269:2013'],
      ['Compressive strength', '≥ 53 MPa at 28 days'],
      ['Initial setting time', '≥ 30 minutes'],
      ['Final setting time', '≤ 600 minutes'],
      ['Heat of hydration', 'Low'],
      ['Packaging', 'Moisture-proof bag'],
      ['Shelf life', '3 months from packing'],
    ];
  }

  return [
    ['Product name', product.name],
    ['Brand', product.brand],
    ['Category', product.category],
    ['Pack / unit', product.unit],
    ['Specification', product.specification],
    ['Minimum order', `${product.minOrderQty} ${product.unit}(s)`],
    ['Authenticity', product.qrVerified ? 'QR verified' : 'Supplier verified'],
    ['Stock status', product.inStock ? 'In stock' : 'Out of stock'],
  ];
}

export function MaterialProductDetailPage() {
  const { productId } = useParams();

  /**
   * The catalogue, not the fixture list.
   *
   * The grid has read the database since materials went server-side; this page
   * kept its own hard-coded copy. So a price changed in the catalogue showed on
   * the shelf and not on the product page — the two disagreeing about the same
   * SKU, with checkout billing a third number. A product added by an admin had
   * no detail page at all.
   */
  const place = useSelectedPlace();
  const [catalogue, setCatalogue] = useState<MaterialSKU[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    let isCurrent = true;
    fetchCatalogue(place.pincode)
      .then((skus) => {
        if (isCurrent) setCatalogue(skus.map(toMaterialSKU));
      })
      .catch(() => {
        if (isCurrent) setLoadFailed(true);
      });

    return () => {
      isCurrent = false;
    };
  // Refetched when the buyer moves: a shelf left over from the last
    // place shows the wrong sellers at the wrong prices.
  }, [place.pincode]);

  /**
   * Every seller of this product, cheapest first.
   *
   * `find` used to take the first matching row and show that one seller's
   * price, so a buyer looking at cement had no way to learn the same bag was
   * cheaper from somebody else. Comparing sellers is the whole reason the
   * catalogue is one product priced by many rather than many products.
   */
  const sellersOfThis = useMemo(
    () =>
      catalogue === null
        ? undefined
        : groupByProduct(catalogue).find((group) => group.id === productId),
    [catalogue, productId],
  );
  const product = sellersOfThis?.offers[0];
  const [quantity, setQuantity] = useState(1);
  const [activeImage, setActiveImage] = useState(0);
  const [deliveryPincode, setDeliveryPincode] = useState('500081');
  const [deliveryChecked, setDeliveryChecked] = useState(false);
  const [isAdded, setIsAdded] = useState(false);
  const [quoteRequested, setQuoteRequested] = useState(false);
  /** Which seller's line was just added, so only that row says so. */
  const [addedOfferId, setAddedOfferId] = useState<string | null>(null);

  useEffect(() => {
    if (product) {
      document.title = `${product.name} — Buy N Build`;
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
      setQuantity(product.minOrderQty);
      setActiveImage(0);
      setIsAdded(false);
      setQuoteRequested(false);
    }
  }, [product]);

  // Redirecting while the catalogue is still loading would bounce anyone who
  // followed a link straight back to the list before the answer arrived.
  if (!catalogue && !loadFailed) {
    return (
      <div
        role="status"
        className="bg-surface min-h-screen py-24 text-center text-sm font-bold text-on-surface-variant"
      >
        Loading product…
      </div>
    );
  }

  if (!product) {
    return <Navigate to="/materials" replace />;
  }

  const siblings = catalogue ?? [];
  const relatedProducts = siblings
    .filter((item) => item.id !== product.id && item.category === product.category)
    .slice(0, 4);
  const fallbackRelated = siblings.filter((item) => item.id !== product.id).slice(0, 4);
  const displayedRelated = relatedProducts.length > 0 ? relatedProducts : fallbackRelated;
  const galleryImages = Array.from(
    new Set(
      [
        product.imageUrl,
        product.category === 'Cement' ? '/ultratech_cement_bags.jpg' : undefined,
        ...displayedRelated.map((item) => item.imageUrl),
      ].filter((image): image is string => Boolean(image)),
    ),
  ).slice(0, 5);
  const specifications = getSpecifications(product);
  const totalPaise = product.pricePaise === null ? null : product.pricePaise * quantity;

  return (
    <div className="min-h-screen bg-surface pb-20 md:pb-0" data-testid="material-product-detail-page">
      <div className="mx-auto min-w-0 max-w-7xl px-4 py-5 sm:px-6 lg:px-8 lg:py-8">
        <nav aria-label="Breadcrumb" className="mb-5 flex flex-wrap items-center gap-2 text-xs font-semibold text-on-surface-variant">
          <Link className="transition-colors hover:text-primary" to="/materials">
            Materials
          </Link>
          <span aria-hidden="true">/</span>
          <Link className="transition-colors hover:text-primary" to={`/materials?category=${product.category}`}>
            {product.category}
          </Link>
          <span aria-hidden="true">/</span>
          <span className="text-on-surface">{product.brand}</span>
        </nav>

        <section className="grid min-w-0 items-start gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(360px,0.95fr)]">
          <div className="grid min-w-0 gap-3 sm:grid-cols-[74px_minmax(0,1fr)]">
            <div className="order-2 flex gap-2 overflow-x-auto sm:order-1 sm:flex-col sm:overflow-visible">
              {galleryImages.map((image, index) => (
                <button
                  key={image}
                  type="button"
                  aria-label={`Show product image ${index + 1}`}
                  aria-pressed={activeImage === index}
                  onClick={() => setActiveImage(index)}
                  className={`h-16 w-16 shrink-0 overflow-hidden rounded-xl border-2 bg-surface-container-lowest p-1.5 transition-all sm:h-[74px] sm:w-[74px] ${
                    activeImage === index
                      ? 'border-primary shadow-sm'
                      : 'border-outline-variant opacity-75 hover:opacity-100'
                  }`}
                >
                  <img src={image} alt="" className="h-full w-full object-contain" />
                </button>
              ))}
            </div>

            <div className="order-1 relative flex aspect-square items-center justify-center overflow-hidden rounded-2xl border border-outline-variant bg-surface-container-low p-8 shadow-sm sm:order-2">
              {galleryImages[activeImage] ? (
                <img
                  src={galleryImages[activeImage]}
                  alt={`${product.name} product view ${activeImage + 1}`}
                  className="max-h-full max-w-full object-contain drop-shadow-xl"
                />
              ) : (
                <span
                  aria-hidden
                  className="flex h-28 w-28 items-center justify-center rounded-3xl bg-slate-200/70 font-heading text-5xl font-black text-slate-400"
                >
                  {product.name.trim().charAt(0).toUpperCase()}
                </span>
              )}
              {product.badge && (
                <span className="absolute left-4 top-4 rounded-full bg-brand-ink px-3 py-1.5 text-[10px] font-black uppercase tracking-[0.12em] text-white">
                  {product.badge}
                </span>
              )}
            </div>
          </div>

          <div className="min-w-0 lg:sticky lg:top-24">
            <p className="text-sm font-black text-primary">{product.brand}</p>
            <h1 className="mt-2 break-words font-heading text-3xl font-extrabold leading-tight tracking-[-0.035em] text-brand-ink sm:text-4xl">
              {product.name}
            </h1>

            <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm font-bold">
              {product.rating && (
                <span className="text-on-surface">
                  <span className="text-primary-container">★</span> {product.rating}{' '}
                  <span className="font-medium text-on-surface-variant">({product.reviewCount} reviews)</span>
                </span>
              )}
              {product.qrVerified && (
                <span className="inline-flex items-center gap-1.5 text-brand-green">
                  <ShieldIcon className="h-4 w-4" /> QR Verified Genuine
                </span>
              )}
              <span className={`inline-flex items-center gap-2 ${product.inStock ? 'text-brand-green' : 'text-error'}`}>
                <span className="h-2 w-2 rounded-full bg-current" />
                {product.inStock ? 'In Stock · Ready to ship' : 'Out of Stock'}
              </span>
            </div>

            <div className="mt-6 rounded-2xl border border-outline-variant bg-surface-container-lowest p-5 shadow-card sm:p-6">
              <div className="flex flex-wrap items-end justify-between gap-3 border-b border-outline-variant pb-5">
                <div>
                  <p className="font-heading text-3xl font-black text-brand-ink">
                    {product.pricePaise === null ? (
                      'Price on request'
                    ) : (
                      <>
                        {formatINR(product.pricePaise)}
                        <span className="ml-1 text-sm font-semibold text-on-surface-variant">/ {product.unit}</span>
                      </>
                    )}
                  </p>
                  <div className="mt-1 flex items-center gap-2 text-sm">
                    <span className="font-semibold text-on-surface-variant line-through">
                      {product.mrpPaise === null ? '' : `MRP ${formatINR(product.mrpPaise)}`}
                    </span>
                    {product.discountPercent && (
                      <span className="font-black text-primary">{product.discountPercent}% off</span>
                    )}
                  </div>
                </div>
                <p className="text-right text-xs font-bold text-on-surface-variant">
                  Total
                  <span className="mt-0.5 block font-heading text-xl font-black text-brand-ink">
                    {totalPaise === null ? 'On request' : formatINR(totalPaise)}
                  </span>
                </p>
              </div>

              <dl className="grid grid-cols-3 gap-3 border-b border-outline-variant py-5 text-xs">
                <div>
                  <dt className="font-medium text-on-surface-variant">Minimum order</dt>
                  <dd className="mt-1 font-extrabold text-on-surface">
                    {product.minOrderQty} {product.unit}s
                  </dd>
                </div>
                <div>
                  <dt className="font-medium text-on-surface-variant">Delivery to</dt>
                  <dd className="mt-1 font-extrabold text-on-surface">Hyderabad</dd>
                </div>
                <div>
                  <dt className="font-medium text-on-surface-variant">Delivery</dt>
                  <dd className="mt-1 font-extrabold text-primary">{product.deliveryTime || 'Same day'}</dd>
                </div>
              </dl>

              <div className="mt-5 grid gap-3 sm:grid-cols-[122px_minmax(0,1fr)]">
                <div className="flex min-h-[48px] items-center justify-between rounded-xl border border-outline-variant bg-white p-1">
                  <button
                    type="button"
                    aria-label="Decrease quantity"
                    disabled={quantity <= product.minOrderQty}
                    onClick={() => setQuantity((current) => Math.max(product.minOrderQty, current - 1))}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-lg font-black text-on-surface transition-colors hover:bg-surface-container-low disabled:cursor-not-allowed disabled:opacity-35"
                  >
                    −
                  </button>
                  <span className="font-heading text-base font-black text-on-surface">{quantity}</span>
                  <button
                    type="button"
                    aria-label="Increase quantity"
                    onClick={() => setQuantity((current) => current + 1)}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-lg font-black text-on-surface transition-colors hover:bg-surface-container-low"
                  >
                    +
                  </button>
                </div>
                <button
                  type="button"
                  disabled={!product.inStock}
                  onClick={() => setIsAdded(true)}
                  className="min-h-[48px] rounded-xl bg-brand-ink px-6 text-sm font-extrabold text-white shadow-sm transition-colors hover:bg-brand-green disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isAdded ? `${quantity} ${product.unit}(s) Added ✓` : 'Add to Order'}
                </button>
              </div>

              <button
                type="button"
                onClick={() => setQuoteRequested(true)}
                className="mt-3 min-h-[48px] w-full rounded-xl border border-outline bg-transparent px-5 text-sm font-extrabold text-brand-ink transition-colors hover:border-primary hover:bg-primary-fixed/60"
              >
                {quoteRequested ? 'Bulk Quote Requested ✓' : 'Request Bulk Quote'}
              </button>

              {/* Everyone selling this, cheapest first.
                  One product priced by several people is the whole model; a
                  page showing only the first of them hides the comparison the
                  buyer came for. */}
              {sellersOfThis !== undefined && sellersOfThis.sellerCount > 1 && (
                <section className="mt-6 border-t border-outline-variant pt-5">
                  <h2 className="font-heading text-sm font-black text-brand-ink">
                    {sellersOfThis.sellerCount} sellers deliver this to you
                  </h2>
                  <ul className="mt-3 divide-y divide-outline-variant">
                    {sellersOfThis.offers
                      .filter((candidate) => candidate.offerId !== null)
                      .map((candidate) => (
                        <li
                          key={candidate.offerId}
                          className="flex flex-wrap items-center justify-between gap-3 py-3"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-on-surface">
                              {candidate.sellerName ?? 'Buy & Build direct'}
                            </p>
                            <p className="text-xs text-on-surface-variant">
                              {candidate.inStock
                                ? (candidate.deliveryTime ?? 'In stock')
                                : 'Out of stock'}
                              {candidate.minOrderQty > 1
                                ? ` · minimum ${candidate.minOrderQty} ${candidate.unit}`
                                : ''}
                            </p>
                          </div>
                          <div className="flex items-center gap-3">
                            <p className="font-heading text-base font-black text-brand-ink">
                              {candidate.pricePaise === null
                                ? '—'
                                : formatINR(candidate.pricePaise)}
                              <span className="ml-1 text-xs font-semibold text-on-surface-variant">
                                / {candidate.unit}
                              </span>
                            </p>
                            <button
                              type="button"
                              disabled={!candidate.inStock || !isBuyable(candidate)}
                              onClick={() => {
                                if (!isBuyable(candidate)) return;
                                addToCart(candidate, candidate.minOrderQty || 1);
                                setAddedOfferId(candidate.offerId);
                              }}
                              className="min-h-[44px] rounded-xl border border-outline px-4 text-xs font-extrabold text-brand-ink transition-colors hover:border-primary disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              {addedOfferId === candidate.offerId ? 'Added ✓' : 'Add'}
                            </button>
                          </div>
                        </li>
                      ))}
                  </ul>
                </section>
              )}

              <div className="mt-5 flex gap-2">
                <label className="flex min-h-[44px] min-w-0 flex-1 items-center rounded-xl border border-outline-variant bg-white px-3">
                  <span className="sr-only">Delivery pincode</span>
                  <input
                    value={deliveryPincode}
                    onChange={(event) => {
                      setDeliveryPincode(event.target.value.replace(/\D/g, '').slice(0, 6));
                      setDeliveryChecked(false);
                    }}
                    inputMode="numeric"
                    className="min-w-0 flex-1 bg-transparent text-sm font-bold text-on-surface outline-none"
                  />
                </label>
                <button
                  type="button"
                  disabled={deliveryPincode.length !== 6}
                  onClick={() => setDeliveryChecked(true)}
                  className="rounded-xl border border-primary px-4 text-xs font-black text-primary transition-colors hover:bg-primary-fixed disabled:opacity-40"
                >
                  Check
                </button>
              </div>
              {deliveryChecked && (
                <p className="mt-2 text-xs font-bold text-brand-green">
                  Delivery available to {deliveryPincode}. Express slot shown at checkout.
                </p>
              )}
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2 text-[11px] font-bold text-on-surface-variant sm:grid-cols-4">
              {['100% Original', 'Authorized Dealer', 'GST Invoice', 'Secure Payments'].map((benefit) => (
                <span key={benefit} className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-surface-container-low px-2 py-2 text-center">
                  <CheckIcon className="h-3.5 w-3.5 text-brand-green" /> {benefit}
                </span>
              ))}
            </div>
          </div>
        </section>

        <section className="mt-10 grid gap-5 rounded-2xl bg-brand-ink p-5 text-white shadow-card sm:grid-cols-3 sm:p-6">
          {[
            ['Verified Supplier', `${product.brand} authorized channel partner`],
            ['QR Verified Genuine', 'Scan the seal on delivery to verify authenticity'],
            ['Genuine Guarantee', 'Original products or a replacement at no extra cost'],
          ].map(([title, description]) => (
            <div key={title} className="flex gap-3 sm:border-r sm:border-white/15 sm:pr-5 last:border-0">
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-primary-container text-primary-fixed-dim">
                <ShieldIcon />
              </span>
              <div>
                <h2 className="text-sm font-extrabold text-white">{title}</h2>
                <p className="mt-1 text-xs font-medium leading-5 text-cream-dim">{description}</p>
              </div>
            </div>
          ))}
        </section>

        <nav aria-label="Product details sections" className="mt-8 flex gap-6 overflow-x-auto border-b border-outline-variant text-sm font-bold text-on-surface-variant">
          {[
            { label: 'Overview', target: 'overview' },
            { label: 'Specifications', target: 'specifications' },
            { label: 'Applications', target: 'applications' },
            { label: 'Delivery & Returns', target: 'delivery-returns' },
            { label: 'Authenticity', target: 'authenticity' },
            { label: `Reviews (${product.reviewCount || 0})`, target: 'reviews' },
          ].map(({ label, target }, index) => (
            <a
              key={label}
              href={`#${target}`}
              className={`shrink-0 border-b-2 px-1 pb-3 transition-colors hover:text-primary ${
                index === 0 ? 'border-brand-ink text-brand-ink' : 'border-transparent'
              }`}
            >
              {label}
            </a>
          ))}
        </nav>

        <div id="overview" className="mt-6 grid gap-5 lg:grid-cols-2">
          <section className="rounded-2xl border border-outline-variant bg-surface-container-lowest p-5 sm:p-6">
            <h2 className="font-heading text-xl font-extrabold text-brand-ink">Product Description</h2>
            <p className="mt-4 text-sm font-medium leading-7 text-on-surface-variant">
              {product.name} is selected for dependable site performance, consistent quality and manufacturer-backed traceability. {product.specification}. Every order is fulfilled by a verified supplier with GST invoicing and batch-level authenticity checks.
            </p>
            <ul className="mt-5 space-y-3">
              {[
                'Consistent quality and site performance',
                'Manufacturer-sealed, traceable packaging',
                'Suitable for professional construction use',
                'Stored and dispatched through verified depots',
              ].map((benefit) => (
                <li key={benefit} className="flex items-center gap-3 text-sm font-semibold text-on-surface">
                  <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-primary-fixed text-primary">
                    <CheckIcon className="h-3.5 w-3.5" />
                  </span>
                  {benefit}
                </li>
              ))}
            </ul>
          </section>

          <section id="specifications" className="rounded-2xl border border-outline-variant bg-surface-container-lowest p-5 sm:p-6">
            <h2 className="font-heading text-xl font-extrabold text-brand-ink">Technical Specifications</h2>
            <dl className="mt-4 divide-y divide-outline-variant">
              {specifications.map(([label, value]) => (
                <div key={label} className="grid grid-cols-[minmax(120px,0.75fr)_minmax(0,1.25fr)] gap-4 py-2.5 text-sm">
                  <dt className="font-semibold text-on-surface-variant">{label}</dt>
                  <dd className="font-bold text-on-surface">{value}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section id="applications" className="rounded-2xl border border-outline-variant bg-surface-container-lowest p-5 sm:p-6">
            <h2 className="font-heading text-xl font-extrabold text-brand-ink">Ideal Applications</h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {CATEGORY_APPLICATIONS[product.category].map((application) => (
                <div key={application} className="flex items-center gap-3 rounded-xl bg-surface-container-low p-3 text-sm font-bold text-on-surface">
                  <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-secondary-fixed text-brand-green">
                    <CheckIcon />
                  </span>
                  {application}
                </div>
              ))}
            </div>
          </section>

          <section id="delivery-returns" className="rounded-2xl border border-outline-variant bg-surface-container-lowest p-5 sm:p-6">
            <h2 className="font-heading text-xl font-extrabold text-brand-ink">Delivery &amp; Returns</h2>
            <dl className="mt-4 space-y-4 text-sm">
              {[
                ['Delivery options', 'Standard same-day and eligible express delivery'],
                ['Delivery area', 'Hyderabad and surrounding serviceable areas'],
                ['Tracking', 'Live order updates from depot to site'],
                ['Returns', 'Defective or damaged products only'],
                ['Damage reporting', 'Report within 24 hours for verification'],
              ].map(([label, value]) => (
                <div key={label} className="grid grid-cols-[120px_minmax(0,1fr)] gap-4">
                  <dt className="font-bold text-on-surface">{label}</dt>
                  <dd className="font-medium text-on-surface-variant">{value}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section id="authenticity" className="rounded-2xl border border-outline-variant bg-surface-container-lowest p-5 sm:p-6">
            <h2 className="font-heading text-xl font-extrabold text-brand-ink">Authenticity Guarantee</h2>
            <div className="mt-5 flex items-start gap-4">
              <span className="inline-flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-primary-fixed text-primary">
                <ShieldIcon className="h-8 w-8" />
              </span>
              <ul className="space-y-3">
                <li className="flex gap-2 text-sm font-medium text-on-surface-variant">
                  <CheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-primary" /> Scan the QR code on delivery to confirm the batch.
                </li>
                <li className="flex gap-2 text-sm font-medium text-on-surface-variant">
                  <CheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-primary" /> Tamper-evident manufacturer packaging.
                </li>
                <li className="flex gap-2 text-sm font-medium text-on-surface-variant">
                  <CheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-primary" /> GST invoice from a verified supplier.
                </li>
              </ul>
            </div>
          </section>

          <section id="reviews" className="rounded-2xl border border-outline-variant bg-surface-container-lowest p-5 sm:p-6">
            <h2 className="font-heading text-xl font-extrabold text-brand-ink">Ratings &amp; Reviews</h2>
            <div className="mt-4 flex items-end gap-3">
              <span className="font-heading text-5xl font-black text-brand-ink">{product.rating || '—'}</span>
              <span className="pb-1 text-sm font-bold text-primary-container">
                ★★★★★
                <span className="mt-1 block text-xs font-medium text-on-surface-variant">
                  {product.reviewCount || 0} verified reviews
                </span>
              </span>
            </div>
            <div className="mt-5 space-y-3 border-t border-outline-variant pt-4">
              <blockquote className="text-sm font-medium leading-6 text-on-surface-variant">
                “Original sealed material, clear batch details and delivery was on time.”
                <footer className="mt-1 text-xs font-extrabold text-on-surface">Ramesh Kumar · Verified buyer</footer>
              </blockquote>
              <blockquote className="border-t border-outline-variant pt-3 text-sm font-medium leading-6 text-on-surface-variant">
                “Good site support and transparent pricing. Packaging arrived undamaged.”
                <footer className="mt-1 text-xs font-extrabold text-on-surface">Suresh B. · Verified buyer</footer>
              </blockquote>
            </div>
          </section>
        </div>

        <section className="mt-12" aria-labelledby="related-materials-heading">
          <div className="flex items-end justify-between gap-4">
            <h2 id="related-materials-heading" className="font-heading text-2xl font-extrabold text-brand-ink">
              You may also need
            </h2>
            <Link className="text-sm font-extrabold text-primary hover:underline" to="/materials">
              View all
            </Link>
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {displayedRelated.map((item) => (
              <Link
                key={item.id}
                to={`/materials/${item.id}`}
                className="group overflow-hidden rounded-2xl border border-outline-variant bg-surface-container-lowest shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-card"
              >
                <div className="flex aspect-[4/3] items-center justify-center bg-surface-container-low p-5">
                  {item.imageUrl ? (
                    <img src={item.imageUrl} alt={item.name} className="max-h-full max-w-full object-contain" />
                  ) : (
                    <span
                      aria-hidden
                      className="flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-200/70 font-heading text-2xl font-black text-slate-400"
                    >
                      {item.name.trim().charAt(0).toUpperCase()}
                    </span>
                  )}
                </div>
                <div className="p-4">
                  <p className="text-[10px] font-black uppercase tracking-[0.1em] text-primary">{item.brand}</p>
                  <h3 className="mt-1 line-clamp-2 font-heading text-base font-extrabold text-brand-ink group-hover:text-primary">
                    {item.name}
                  </h3>
                  <p className="mt-3 font-heading text-xl font-black text-brand-ink">
                    {item.pricePaise === null ? (
                      'Price on request'
                    ) : (
                      <>
                        {formatINR(item.pricePaise)}
                        <span className="ml-1 text-xs font-semibold text-on-surface-variant">/ {item.unit}</span>
                      </>
                    )}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
