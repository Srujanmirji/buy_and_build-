import { useEffect, useMemo, useState } from 'react';
import { useSelectedPlace } from '../../../shared/stores/location.store';
import { data, Link, Navigate, useNavigate, useParams } from 'react-router';
import type { LoaderFunctionArgs, MetaFunction } from 'react-router';
import { visitorHeaders } from '../../../shared/api/api-origin';
import { loaded } from '../../../shared/api/problem';
import { RouteErrorBoundary } from '../../../shared/components/RouteErrorBoundary';
import { ReportMaterial } from '../components/ReportMaterial';
import { formatINR, formatINRRange } from '@buybuild/utils/formatters';
import { fetchCataloguePage } from '../../../shared/api/orders.api';
import { groupByProduct } from '../grouping';
import { descriptionSections } from '../description-sections';
import { isBuyable } from '../../../shared/types/materials';
import { addToCart } from '../../../shared/stores/cart.store';
import { CATEGORY_SLUG, toMaterialSKU, withGstPaise } from '../../../shared/lib/catalogue';
import type { MaterialSKU } from '../../../shared/types/materials';
import { MarketplaceIcon } from '../../../shared/components/MarketplaceIcon';
import { ProductPicture } from '../../../shared/components/MaterialArt';
import { publicUrl } from '../../../shared/lib/public-url';
import { publicPageTags } from '../../../shared/lib/page-meta';
import { photoAt, photoSrcSet } from '../../../shared/lib/photo-size';
import { EnquireDialog, type EnquiryTarget } from '../components/EnquireDialog';
import { ProductDescription } from '../components/ProductDescription';
import { ProductDetailTabs } from '../components/ProductDetailTabs';
import { ProductOptionPicker } from '../components/ProductOptionPicker';
import { ProductEnquiryPanel, SellerFacts } from '../components/ProductEnquiryPanel';
import { fetchSellersStocking } from '../../../shared/api/marketplace.api';
import type { StockingSellerList } from '@buybuild/contracts/types';
import { YourListLink } from '../components/YourListLink';
import { useMaterialsOrdering } from '../../../shared/hooks/use-materials-ordering';
import { ICON_TIP } from '../../../shared/lib/icon-tip';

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

/** Keyed by the category's key, which never changes when it is renamed. None, no list. */
const CATEGORY_APPLICATIONS: Record<string, string[]> = {
  cement: [
    'Residential and commercial buildings',
    'Foundations and footings',
    'RCC structures and columns',
    'Plastering and masonry works',
    'Precast concrete',
    'Bridges and flyovers',
  ],
  steel: ['RCC reinforcement', 'Foundations', 'Columns and beams', 'Infrastructure works'],
  plywood: ['Kitchen cabinetry', 'Wardrobes', 'Furniture', 'Moisture-prone interiors'],
  paints: ['Exterior walls', 'Weather protection', 'Concrete surfaces', 'Masonry finishes'],
  electrical: ['Residential wiring', 'Commercial wiring', 'Concealed conduits', 'Panel connections'],
  plumbing: ['Underground drainage', 'Waste-water lines', 'Residential plumbing', 'Commercial sites'],
  hardware: ['Metal fabrication', 'Tile cutting', 'Site maintenance', 'Workshop use'],
  kitchen_bath: ['Modular kitchens', 'Utility areas', 'Renovations', 'New construction'],
  tiles: ['Floors', 'Wall cladding', 'Bathrooms', 'Outdoor paving'],
  waterproofing: ['Terraces and roofs', 'Bathrooms', 'Basements', 'Water tanks'],
  adhesives: ['Wood and laminate bonding', 'Tile fixing', 'Sealing joints', 'Repairs'],
  walling: ['Load-bearing walls', 'Partition walls', 'Boundary walls', 'Infill masonry'],
  aggregates: ['Concrete mixing', 'Plastering', 'Road base', 'Backfilling'],
  concrete: ['Slabs and columns', 'Drainage', 'Precast elements', 'Foundations'],
  roofing: ['Industrial sheds', 'Residential roofs', 'Facade cladding', 'Warehouses'],
  doors_windows: ['Main entrances', 'Interior rooms', 'Balconies', 'Ventilation'],
  modular_kitchen: ['Kitchens', 'Wardrobes', 'Storage units', 'Renovations'],
  laminates_decor: ['Furniture surfaces', 'Wall panels', 'Cabinet finishes', 'Interior decor'],
};

/**
 * Only what the catalogue records for this product: nothing is filled in by
 * hand. The admin's own specifications come after what every product has, in
 * the order they were set; an empty value is left out rather than shown blank.
 */
function getSpecifications(product: MaterialSKU): [string, string][] {
  const rows: [string, string][] = [
    ['Product name', product.name],
    ['Brand', product.brand],
    ['Category', product.category],
    ['Pack / unit', product.unit],
    ['Specification', product.specification.trim()],
    ...(product.specs ?? []).map((spec): [string, string] => [spec.label, spec.value]),
    ['HSN code', product.hsnCode ?? ''],
    ['GST', `${product.gstRateBp / 100}%`],
    ['Minimum order', `${product.minOrderQty} ${product.unit}(s)`],
    // With no offer nobody sells it, which is not the same as sold out.
    ['Stock status', product.offerId === null ? '' : product.inStock ? 'In stock' : 'Out of stock'],
  ];
  return rows.filter(([, value]) => value !== '');
}

/**
 * Size and weight rows, shown on their own Dimensions tab as GoBuildMart does.
 * Read from the label the admin typed, so there is nothing extra to fill in.
 */
const DIMENSION_LABEL =
  /^(length|width|breadth|height|depth|thickness|diameter|dia|size|dimensions?|weight|net weight|gross weight|coverage)\b/i;
function isDimension(label: string) {
  return DIMENSION_LABEL.test(label.trim());
}

function SpecTable({ rows }: { rows: [string, string][] }) {
  return (
    <dl className="mt-4 divide-y divide-outline-variant">
      {rows.map(([label, value]) => (
        <div key={label} className="flex flex-wrap gap-x-4 py-2.5 text-sm md:grid md:grid-cols-[minmax(120px,0.75fr)_minmax(0,1.25fr)]">
          <dt className="min-w-0 flex-[3_1_6rem] break-words font-semibold text-on-surface-variant">{label}</dt>
          <dd className="min-w-0 flex-[5_1_6rem] break-words font-bold text-on-surface">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * Only whether the product exists, and what a search result or a shared link
 * shows of it: its name, picture and one address. Prices depend
 * on the buyer's pincode, which only the browser knows, so the page itself
 * still loads them there. An unknown code is a real 404 rather than a page
 * that redirects after it has loaded.
 */
export async function loader({ params, request }: LoaderFunctionArgs) {
  const { items } = await loaded(
    fetchCataloguePage({ codes: [params.productId ?? ''], limit: 1 }, visitorHeaders(request)),
  );
  const sku = items[0];
  if (!sku) throw data('This product is not in the catalogue.', { status: 404 });
  return {
    name: sku.name,
    brand: sku.brandName,
    imageUrl: sku.imageUrl,
    canonicalUrl: `${publicUrl(request).origin}/materials/${encodeURIComponent(sku.skuCode)}`,
  };
}

export const meta: MetaFunction<typeof loader> = ({ data: product }) => {
  if (!product) return [{ title: 'Product not found — Buy N Build' }];

  const description = `${product.name} by ${product.brand}: compare sellers and prices near you on Buy N Build.`;
  return publicPageTags({
    title: `${product.name} — Buy N Build`,
    description,
    url: product.canonicalUrl,
    shareTitle: product.name,
    image: product.imageUrl,
  });
};

export { RouteErrorBoundary as ErrorBoundary };

/** Products suggested under one product's page. */
const RELATED_COUNT = 4;

export function MaterialProductDetailPage() {
  const { productId } = useParams();
  const MATERIALS_ORDERING = useMaterialsOrdering();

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
  const navigate = useNavigate();
  /**
   * What was loaded, with the product and place it was loaded for. Choosing
   * another size changes the address before its data arrives: read against the
   * new address, the old data has no such product, and the buyer was sent back
   * to the materials list. So the page shows the product it has until the next
   * one is here.
   */
  const [loaded, setLoaded] = useState<{ productId: string; pincode: string; skus: MaterialSKU[] } | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let isCurrent = true;
    setLoadFailed(false);

    // This product with every seller of it, then a few from its category to
    // suggest. Only those: the whole catalogue used to come down to show one.
    const load = async () => {
      const own = productId
        ? (await fetchCataloguePage({ pincode: place.pincode, codes: [productId] })).items.map(toMaterialSKU)
        : [];
      const category = own[0] ? CATEGORY_SLUG[own[0].category] : undefined;
      // A related shelf that fails to load is a missing extra, not a broken page.
      // The category page usually holds this product too. `own` already has
      // every offer of it; counted again, one seller showed as two.
      const ownIds = new Set(own.map((sku) => sku.id));
      const related = category
        ? await fetchCataloguePage({ pincode: place.pincode, category, limit: RELATED_COUNT + 1 })
            .then((page) => page.items.map(toMaterialSKU).filter((sku) => !ownIds.has(sku.id)))
            .catch(() => [])
        : [];
      return [...own, ...related];
    };

    load()
      .then((skus) => {
        if (isCurrent) setLoaded({ productId: productId ?? '', pincode: place.pincode, skus });
      })
      .catch(() => {
        if (isCurrent) setLoadFailed(true);
      });

    return () => {
      isCurrent = false;
    };
  }, [place.pincode, productId, attempt]);

  // Nothing is kept when the buyer moves: a shelf left over from the last
  // place shows the wrong sellers at the wrong prices.
  const current = loaded?.pincode === place.pincode ? loaded : null;
  const catalogue = current?.skus ?? null;
  const shownId = current?.productId;
  const isSwitching = shownId !== undefined && shownId !== productId;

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
        : groupByProduct(catalogue).find((group) => group.id === shownId),
    [catalogue, shownId],
  );
  const product = sellersOfThis?.offers[0];
  /**
   * The quantity the buyer chose, remembered against the product it was chosen
   * on, and never below that product's minimum order.
   *
   * Worked out on each render rather than reset by an effect: the effect drew 1
   * for a frame before the minimum, and it ran again whenever prices reloaded
   * (moving pincode), quietly putting the buyer's choice back to the minimum.
   */
  const [chosen, setChosen] = useState<{ productId: string; quantity: number } | null>(null);
  const minimum = product?.minOrderQty ?? 1;
  const quantityOf = (pick: typeof chosen) =>
    pick !== null && pick.productId === shownId ? Math.max(minimum, pick.quantity) : minimum;
  const quantity = quantityOf(chosen);
  const changeQuantity = (delta: number) =>
    setChosen((pick) => ({ productId: shownId ?? '', quantity: quantityOf(pick) + delta }));
  const [activeImage, setActiveImage] = useState(0);
  const [isAdded, setIsAdded] = useState(false);
  /** Which seller's line was just added, so only that row says so. */
  const [addedOfferId, setAddedOfferId] = useState<string | null>(null);
  const [enquiry, setEnquiry] = useState<EnquiryTarget | null>(null);
  /**
   * With the cart on, the best seller's stock and dispatch for the tiles by
   * the price: in stock first, then cheapest. The enquiry panel loads its own.
   */
  const [bestStocking, setBestStocking] = useState<StockingSellerList['items'][number] | null>(null);
  useEffect(() => {
    if (!MATERIALS_ORDERING || !productId) return;
    let isCurrent = true;
    setBestStocking(null);
    fetchSellersStocking(productId, place.pincode)
      .then((result) => {
        if (!isCurrent) return;
        const best = [...result.items].sort(
          (a, b) => Number(b.inStock) - Number(a.inStock) || (a.pricePaise ?? Infinity) - (b.pricePaise ?? Infinity),
        )[0];
        setBestStocking(best ?? null);
      })
      .catch(() => {
        if (isCurrent) setBestStocking(null);
      });
    return () => {
      isCurrent = false;
    };
  }, [MATERIALS_ORDERING, productId, place.pincode]);

  useEffect(() => {
    if (product) {
      document.title = `${product.name} — Buy N Build`;
      // Where the page sits is ScrollRestoration's job: a new product opens at
      // the top, another size of this one stays where the buyer is reading.
      setActiveImage(0);
      setIsAdded(false);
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

  if (loadFailed) {
    return (
      <div className="bg-surface min-h-screen px-4 py-24 text-center" role="alert">
        <h1 className="text-lg font-bold text-on-surface">We could not load this product</h1>
        <p className="mt-2 text-sm text-on-surface-variant">Check your connection and try again.</p>
        <div className="mt-6 flex justify-center gap-3">
          <button
            type="button"
            className="min-h-11 rounded-lg bg-primary px-5 text-sm font-bold text-on-primary"
            onClick={() => setAttempt((n) => n + 1)}
          >
            Try again
          </button>
          <Link className="inline-flex min-h-11 items-center px-3 text-sm font-bold text-primary" to="/materials">
            Back to materials
          </Link>
        </div>
      </div>
    );
  }

  if (!product) {
    return <Navigate to="/materials" replace />;
  }

  // The catalogue has a row per seller's offer, so one product can appear
  // several times. Suggestions are products, so keep one row per SKU.
  const siblings = [
    ...new Map((catalogue ?? []).filter((item) => item.id !== product.id).map((item) => [item.id, item])).values(),
  ];
  const relatedProducts = siblings
    .filter((item) => item.category === product.category)
    .slice(0, RELATED_COUNT);
  const displayedRelated = relatedProducts.length > 0 ? relatedProducts : siblings.slice(0, RELATED_COUNT);
  // Our own price has no seller: nothing here may say one is near, or will call.
  const hasSeller = MATERIALS_ORDERING || (sellersOfThis?.sellerCount ?? 0) > 0;
  // With the cart on, every priced offer is a row to buy from, ours included.
  const comparedCount = (MATERIALS_ORDERING ? sellersOfThis?.offerCount : sellersOfThis?.sellerCount) ?? 0;
  // This product's own photo only: another product's picture would show a
  // buyer something they are not ordering.
  // The main photo, then the rest the admin added, each once.
  const galleryImages = [...new Set([product.imageUrl, ...(product.images ?? [])].filter((url): url is string => Boolean(url)))];
  const categorySlug = CATEGORY_SLUG[product.category] ?? product.category;
  const specifications = getSpecifications(product);
  const sections = descriptionSections(product.description ?? '');
  // GST worked on the whole line, as the server bills it, not per unit.
  const totalPaise =
    product.pricePaise === null ? null : withGstPaise(product.pricePaise * quantity, product.gstRateBp);

  return (
    <div
      className={`min-h-screen bg-surface pb-20 transition-opacity md:pb-0 ${isSwitching ? 'opacity-60' : ''}`}
      aria-busy={isSwitching}
      // Still the last product until the next one is here: nothing on it can be pressed.
      inert={isSwitching}
      data-testid="material-product-detail-page"
    >
      <div className="mx-auto min-w-0 max-w-7xl px-4 py-5 sm:px-6 lg:px-8 lg:py-8">
        <YourListLink className="mb-4" />

        {/* Every level, as GoBuildMart shows it: each one a filtered list. */}
        <nav aria-label="Breadcrumb" className="mb-5 flex flex-wrap items-center gap-2 text-xs font-semibold text-on-surface-variant">
          <Link className="transition-colors hover:text-primary" to="/">
            Home
          </Link>
          <span aria-hidden="true">›</span>
          <Link className="transition-colors hover:text-primary" to="/materials">
            Materials
          </Link>
          <span aria-hidden="true">›</span>
          <Link
            className="transition-colors hover:text-primary"
            to={`/materials?category=${encodeURIComponent(categorySlug)}`}
          >
            {product.category}
          </Link>
          {product.subcategory && product.subcategoryName ? (
            <>
              <span aria-hidden="true">›</span>
              <Link
                className="transition-colors hover:text-primary"
                to={`/materials?category=${encodeURIComponent(categorySlug)}&subcategory=${encodeURIComponent(product.subcategory)}`}
              >
                {product.subcategoryName}
              </Link>
            </>
          ) : null}
          {product.productType && product.productTypeName ? (
            <>
              <span aria-hidden="true">›</span>
              <Link
                className="transition-colors hover:text-primary"
                to={`/materials?category=${encodeURIComponent(categorySlug)}&subcategory=${encodeURIComponent(product.productType)}`}
              >
                {product.productTypeName}
              </Link>
            </>
          ) : null}
          <span aria-hidden="true">›</span>
          <span className="line-clamp-1 text-on-surface">{product.name}</span>
        </nav>

        <section className="grid min-w-0 items-start gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(360px,0.95fr)]">
          {/* The photo, with its thumbnails in a row underneath, GoBuildMart's way. */}
          <div className="flex min-w-0 flex-col gap-3">
            <div className="relative flex aspect-square items-center justify-center overflow-hidden rounded-2xl border border-outline-variant bg-[#ffffff] shadow-sm">
              <ProductPicture
                src={galleryImages[activeImage]}
                category={product.category}
                subcategory={product.subcategory}
                alt={`${product.name} product view ${activeImage + 1}`}
                className="max-h-full max-w-full object-contain outline-none"
                artClassName="h-3/4 w-3/4 drop-shadow-xl"
                priority
              />
            </div>
            <div className="flex gap-2 overflow-x-auto pb-1" data-testid="product-thumbnails">
              {galleryImages.map((image, index) => (
                <button
                  key={image}
                  type="button"
                  aria-label={`Show product image ${index + 1}`}
                  aria-pressed={activeImage === index}
                  onClick={() => setActiveImage(index)}
                  className={`h-16 w-16 shrink-0 overflow-hidden rounded-xl border-2 bg-[#ffffff] p-0.5 transition sm:h-20 sm:w-20 ${
                    activeImage === index
                      ? 'border-primary shadow-sm'
                      : 'border-outline-variant opacity-75 hover:opacity-100'
                  }`}
                >
                  <ProductPicture
                    src={image}
                    category={product.category}
                    subcategory={product.subcategory}
                    className="h-full w-full object-contain"
                    artClassName="h-full w-full"
                  />
                </button>
              ))}
            </div>

          </div>

          <div className="min-w-0 lg:sticky lg:top-24">
            <p className="text-sm font-black text-primary">{product.brand}</p>
            <h1 className="mt-2 break-words font-heading text-3xl font-extrabold leading-tight tracking-[-0.035em] text-brand-ink sm:text-4xl">
              {product.name}
            </h1>
            {/* The product's own code, what an enquiry or the team names it by. */}
            <p className="mt-1 text-sm font-medium text-on-surface-variant" data-testid="product-code">
              Code: <span className="uppercase">{product.id}</span>
            </p>

            <ProductOptionPicker skuCode={product.id} />

            {product.offerId !== null && (hasSeller || !product.inStock) && (
            <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs font-bold">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 ${
                  product.inStock ? 'bg-emerald-50 text-brand-green' : 'bg-rose-50 text-error'
                }`}
                data-testid="stock-badge"
              >
                <MarketplaceIcon name={product.inStock ? 'box' : 'alert'} className="h-3.5 w-3.5" />
                {product.inStock ? (MATERIALS_ORDERING ? 'In Stock · Ready to ship' : 'In stock near you') : 'Out of Stock'}
              </span>
            </div>
            )}

            <div className="mt-6 rounded-2xl border border-outline-variant bg-surface-container-lowest p-[min(1.25rem,5.5vw)] shadow-card sm:p-6">
              {/* Ordering is off for now: a range and Enquire now instead of a
                  price and a cart. The cart below stays for when it is back. */}
              {!MATERIALS_ORDERING ? (
                <ProductEnquiryPanel
                  offers={sellersOfThis?.offers ?? [product]}
                  skuCode={product.id}
                  name={product.name}
                  gstRateBp={product.gstRateBp}
                  hsnCode={product.hsnCode ?? null}
                  unit={product.unit}
                  pincode={place.pincode}
                  onEnquire={(sellerId) =>
                    setEnquiry({
                      kind: 'product',
                      product: { skuCode: product.id, name: product.name, unit: product.unit },
                      ...(sellerId ? { preselect: sellerId } : {}),
                    })
                  }
                  onAskTeam={() => navigate(`/support?about=${encodeURIComponent(product.name)}#ticket`)}
                />
              ) : (
              <>
              <div className="flex flex-wrap items-end justify-between gap-3 border-b border-outline-variant pb-5">
                <div>
                  <p className="font-heading text-3xl font-black text-brand-ink">
                    {product.pricePaise === null ? (
                      'Price on request'
                    ) : (
                      <>
                        {formatINR(withGstPaise(product.pricePaise, product.gstRateBp))}
                        <span className="ml-1 inline-block text-sm font-semibold text-on-surface-variant">
                          / {product.unit} incl. GST
                        </span>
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
                  {totalPaise === null ? 'Total' : 'Total incl. GST'}
                  <span className="mt-0.5 block font-heading text-xl font-black text-brand-ink">
                    {totalPaise === null ? 'On request' : formatINR(totalPaise)}
                  </span>
                </p>
              </div>

              {/* The best seller's stock and dispatch, then HSN and GST, as the
                  enquiry panel shows them. */}
              <div className="border-b border-outline-variant pb-5">
                <SellerFacts
                  seller={bestStocking}
                  unit={product.unit}
                  hsnCode={product.hsnCode ?? null}
                  gstRateBp={product.gstRateBp}
                  hasDispatch
                />
                <p className="mt-3 text-xs text-on-surface-variant">
                  Minimum order <span className="font-bold text-on-surface">{product.minOrderQty} {product.unit}s</span> · prices for{' '}
                  <span className="font-bold text-on-surface">{place.pincode}</span>
                </p>
              </div>

              <div className="mt-5 grid gap-3 sm:grid-cols-[122px_minmax(0,1fr)]">
                <div className="flex min-h-[48px] items-center justify-between rounded-xl border border-outline-variant bg-white p-1">
                  <button
                    type="button"
                    aria-label="Decrease quantity"
                    data-tip="Decrease quantity"
                    disabled={quantity <= product.minOrderQty}
                    onClick={() => changeQuantity(-1)}
                    className={`relative inline-flex h-11 w-11 items-center justify-center rounded-lg text-lg font-black text-on-surface transition-colors hover:bg-surface-container-low disabled:cursor-not-allowed disabled:opacity-35 ${ICON_TIP} after:!left-0 after:!right-auto`}
                  >
                    −
                  </button>
                  <span className="font-heading text-base font-black text-on-surface">{quantity}</span>
                  <button
                    type="button"
                    aria-label="Increase quantity"
                    data-tip="Increase quantity"
                    onClick={() => changeQuantity(1)}
                    className={`relative inline-flex h-11 w-11 items-center justify-center rounded-lg text-lg font-black text-on-surface transition-colors hover:bg-surface-container-low ${ICON_TIP}`}
                  >
                    +
                  </button>
                </div>
                <button
                  type="button"
                  disabled={!product.inStock || !isBuyable(product)}
                  aria-describedby={
                    !product.inStock || !isBuyable(product) ? 'add-why' : undefined
                  }
                  onClick={() => {
                    if (!isBuyable(product)) return;
                    addToCart(product, quantity);
                    setIsAdded(true);
                  }}
                  className="min-h-[48px] rounded-xl bg-brand-ink px-6 text-sm font-extrabold text-white shadow-sm transition-colors hover:bg-brand-green disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isAdded ? (
                    <>
                      {quantity} {product.unit}(s) Added{' '}
                      <MarketplaceIcon name="check" className="inline h-4 w-4 align-text-bottom" />
                    </>
                  ) : (
                    'Add to Order'
                  )}
                </button>
              </div>

              {(!product.inStock || !isBuyable(product)) && (
                <p id="add-why" className="mt-2 text-xs font-semibold text-on-surface-variant">
                  {product.inStock
                    ? 'This has no price yet, so it cannot be ordered.'
                    : 'Out of stock, so it cannot be ordered right now.'}
                </p>
              )}

              <button
                type="button"
                // Sent nothing anywhere: it changed its own label and the request
                // was lost. Support is a real queue someone answers.
                onClick={() => navigate(`/support?about=${encodeURIComponent(`Bulk quote: ${product.name}`)}#ticket`)}
                className="mt-3 min-h-[48px] w-full rounded-xl border border-outline bg-transparent px-5 text-sm font-extrabold text-brand-ink transition-colors hover:border-primary hover:bg-primary-fixed/60"
              >
                Ask for a bulk price
              </button>

              {/* Everyone selling this, cheapest first.
                  One product priced by several people is the whole model; a
                  page showing only the first of them hides the comparison the
                  buyer came for. */}
              {sellersOfThis !== undefined && comparedCount > 1 && (
                <section className="mt-6 border-t border-outline-variant pt-5">
                  <h2 className="font-heading text-sm font-black text-brand-ink">
                    {comparedCount} sellers deliver this to you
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
                              {candidate.sellerName ?? 'Buy N Build direct'}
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
                                : formatINR(withGstPaise(candidate.pricePaise, candidate.gstRateBp))}
                              <span className="ml-1 text-xs font-semibold text-on-surface-variant">
                                / {candidate.unit} incl. GST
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
                              {addedOfferId === candidate.offerId ? (
                                <>
                                  Added{' '}
                                  <MarketplaceIcon
                                    name="check"
                                    className="inline h-3.5 w-3.5 align-text-bottom"
                                  />
                                </>
                              ) : (
                                'Add'
                              )}
                            </button>
                          </div>
                        </li>
                      ))}
                  </ul>
                </section>
              )}
              </>
              )}

              {sellersOfThis ? <ReportMaterial skuCode={sellersOfThis.id} /> : null}
            </div>
          </div>
        </section>

        <ProductDetailTabs
          tabs={[
            {
              id: 'description',
              label: 'Description',
              content: (
                <section>
                  <h2 className="font-heading text-xl font-extrabold text-brand-ink">Product Description</h2>
                  {/* The admin's own words when there are some, kept in paragraphs. */}
                  {product.description ? (
                    <ProductDescription sections={sections} />
                  ) : null}
                  <p className="mt-4 text-sm font-medium leading-7 text-on-surface-variant">
                    {product.description
                      ? null
                      : `${[product.name, product.specification.trim().replace(/\.+$/, '')].filter(Boolean).join(', ')}.`}
                    {/* Only when the list above is there to compare. */}
                    {comparedCount > 1 && ' Compare the sellers above, each at its own price for your pincode.'}
                  </p>
                  {/* The product's particulars under its description, as GoBuildMart
                      lists them. One nobody has filled in is left out, not shown blank. */}
                  <div className="mt-5 overflow-hidden rounded-xl border border-outline-variant px-4" data-testid="product-particulars">
                    <SpecTable
                      rows={(
                        [
                          ['Name', product.name],
                          ['Code', product.id.toUpperCase()],
                          ['Brand', product.brand],
                          ['Category', product.category],
                          ['Sub-category', product.subcategoryName ?? ''],
                          ['Type', product.productTypeName ?? ''],
                          ['Sold per', product.unit],
                          ['HSN code', product.hsnCode ?? ''],
                          ['GST rate', `${product.gstRateBp / 100}%`],
                        ] satisfies [string, string][]
                      ).filter(([, value]) => value !== '')}
                    />
                  </div>
                </section>
              ),
            },
            {
              id: 'specifications',
              label: 'Key Specifications',
              content: (
                <section>
                  <h2 className="font-heading text-xl font-extrabold text-brand-ink">Technical Specifications</h2>
                  <SpecTable rows={specifications.filter(([label]) => !isDimension(label))} />
                </section>
              ),
            },
            ...((product.features ?? []).length > 0
              ? [
                  {
                    id: 'features',
                    label: 'Key Features',
                    content: (
                      <section>
                        <h2 className="font-heading text-xl font-extrabold text-brand-ink">Key Features</h2>
                        <ul className="mt-4 space-y-3" data-testid="product-features">
                          {(product.features ?? []).map((feature) => (
                            <li key={feature} className="flex items-center gap-3 text-sm font-semibold text-on-surface">
                              <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary-fixed text-primary">
                                <CheckIcon className="h-3.5 w-3.5" />
                              </span>
                              {feature}
                            </li>
                          ))}
                        </ul>
                      </section>
                    ),
                  },
                ]
              : []),
            ...(specifications.some(([label]) => isDimension(label))
              ? [
                  {
                    id: 'dimensions',
                    label: 'Dimensions',
                    content: (
                      <section>
                        <h2 className="font-heading text-xl font-extrabold text-brand-ink">Dimensions</h2>
                        <SpecTable rows={specifications.filter(([label]) => isDimension(label))} />
                      </section>
                    ),
                  },
                ]
              : []),
            // The category's general list, unless the description says what this product is best for.
            ...(!sections.some(({ kind }) => kind === 'best') && (CATEGORY_APPLICATIONS[categorySlug] ?? []).length > 0
              ? [
                  {
                    id: 'applications',
                    label: 'Applications',
                    content: (
                      <section>
                        <h2 className="font-heading text-xl font-extrabold text-brand-ink">Ideal Applications</h2>
                        <div className="mt-4 grid gap-3 sm:grid-cols-2">
                          {(CATEGORY_APPLICATIONS[categorySlug] ?? []).map((application) => (
                            <div key={application} className="flex items-center gap-3 rounded-xl bg-surface-container-low p-3 text-sm font-bold text-on-surface">
                              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-secondary-fixed text-brand-green">
                                <CheckIcon />
                              </span>
                              {application}
                            </div>
                          ))}
                        </div>
                      </section>
                    ),
                  },
                ]
              : []),
            ...(hasSeller
              ? [
                  {
                    id: 'delivery-returns',
                    label: MATERIALS_ORDERING ? 'Delivery & Returns' : 'How buying works',
                    content: (
                      <section>
                        <h2 className="font-heading text-xl font-extrabold text-brand-ink">
                          {MATERIALS_ORDERING ? 'Delivery & Returns' : 'How buying works'}
                        </h2>
                        <dl className="mt-4 space-y-4 text-sm">
                          {(MATERIALS_ORDERING
                            ? [
                                [
                                  'Delivery',
                                  'To your site, at the delivery rate for your pincode. It is added when you place the order.',
                                ],
                                ['Delivery area', `Sellers who serve ${place.pincode}`],
                                ['Problems', 'Damaged or wrong items: contact support with your order number.'],
                              ]
                            : [
                                ['Price', 'Each seller’s price is shown above. They confirm it when they call you.'],
                                ['Delivery', 'Agreed with the seller on that call.'],
                                ['Sellers', `Verified shops that serve ${place.pincode}`],
                              ]
                          ).map(([label, value]) => (
                            <div key={label} className="grid grid-cols-[120px_minmax(0,1fr)] gap-4">
                              <dt className="font-bold text-on-surface">{label}</dt>
                              <dd className="font-medium text-on-surface-variant">{value}</dd>
                            </div>
                          ))}
                        </dl>
                      </section>
                    ),
                  },
                ]
              : []),
          ]}
        />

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
                className="group overflow-hidden rounded-2xl border border-outline-variant bg-surface-container-lowest shadow-sm transition hover:-translate-y-0.5 hover:shadow-card"
              >
                <div className="flex aspect-square items-center justify-center bg-[#ffffff]">
                  <ProductPicture
                    src={photoAt(item.imageUrl, 480)}
                    srcSet={photoSrcSet(item.imageUrl)}
                    sizes="(min-width: 1024px) 300px, (min-width: 640px) 50vw, 100vw"
                    category={item.category}
                    subcategory={item.subcategory}
                    alt={item.name}
                    className="h-full w-full object-contain outline-none"
                    artClassName="h-full max-h-32 w-full"
                  />
                </div>
                <div className="p-4">
                  <p className="text-[10px] font-black uppercase tracking-[0.1em] text-primary">{item.brand}</p>
                  <h3 className="mt-1 line-clamp-2 font-heading text-base font-extrabold text-brand-ink group-hover:text-primary">
                    {item.name}
                  </h3>
                  <p className="mt-3 font-heading text-xl font-black text-brand-ink">
                    {item.priceRange ? (
                      <>
                        {formatINRRange(item.priceRange)}
                        <span className="ml-1 text-xs font-semibold text-on-surface-variant">/ {item.unit} incl. GST</span>
                      </>
                    ) : (
                      'Price on request'
                    )}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      </div>

      <EnquireDialog target={enquiry} pincode={place.pincode} onClose={() => setEnquiry(null)} />
    </div>
  );
}

// Route module: the framework renders the default export for this path.
export default MaterialProductDetailPage;
