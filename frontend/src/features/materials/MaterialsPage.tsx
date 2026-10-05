import { useEffect, useMemo, useState } from 'react';
import { useSelectedPlace } from '../../lib/locationStore';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { Skeleton } from '@buybuild/ui/Skeleton';
import { EmptyState } from '@buybuild/ui/EmptyState';
import { fetchCatalogue } from '../orders/orders.client';
import { toMaterialSKU } from './catalogue';
import { groupByProduct } from './grouping';
import { isBuyable, type BuyableSKU, type MaterialSKU } from './types';
import { formatINR } from '../../lib/formatters';
import {
  FREE_DELIVERY_THRESHOLD_PAISE,
  addToCart as storeAddToCart,
  clearCart,
  setQuantity,
  useCart,
} from '../../lib/cartStore';
import { useAdsStore } from '../../lib/adsStore';
import { SponsoredBanner } from './components/SponsoredBanner';
import { SponsoredProductBadge } from './components/SponsoredProductBadge';
import { FeaturedBrands } from './components/FeaturedBrands';
import {
  SPONSORED_BANNERS,
  SPONSORED_PRODUCT_CAMPAIGNS,
  FEATURED_BRAND_CAMPAIGNS,
} from './ads/adFixtures';

export function MaterialsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { activeMaterialsHeroAds, incrementClick } = useAdsStore();
  /**
   * The catalogue, from the server.
   *
   * Browsing used to read a hard-coded list while checkout priced from the
   * database. Two sources for one set of prices is how a customer sees Rs380
   * and is billed Rs400 — checkout still guards against that, but the real fix
   * is for both to read the same rows.
   */
  // What is on sale depends on where the buyer is: sellers register the
  // pincodes they deliver to, and only theirs reach this buyer.
  const place = useSelectedPlace();
  const [catalogue, setCatalogue] = useState<MaterialSKU[]>([]);
  const [isCatalogueLoading, setIsCatalogueLoading] = useState(true);
  const [catalogueError, setCatalogueError] = useState('');

  useEffect(() => {
    let isCurrent = true;
    fetchCatalogue(place.pincode)
      .then((skus) => {
        if (!isCurrent) return;
        setCatalogue(skus.map(toMaterialSKU));
        setCatalogueError('');
      })
      .catch((error: unknown) => {
        if (!isCurrent) return;
        setCatalogueError(
          error instanceof Error ? error.message : 'Could not load the materials catalogue.',
        );
      })
      .finally(() => {
        if (isCurrent) setIsCatalogueLoading(false);
      });

    return () => {
      isCurrent = false;
    };
  // Refetched when the buyer moves: a shelf left over from the last
    // place shows the wrong sellers at the wrong prices.
  }, [place.pincode]);

  const [currentAdIndex, setCurrentAdIndex] = useState(0);
  const cart = useCart();
  const [isCartDrawerOpen, setIsCartDrawerOpen] = useState(false);
  const [deliveryPincode, setDeliveryPincode] = useState('560001');
  const [deliverySlot, setDeliverySlot] = useState('60-Min Instant Express');
  const [wishlist, setWishlist] = useState<string[]>([]);

  // Filters State
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [selectedBrands, setSelectedBrands] = useState<string[]>([]);
  const [deliveryFilter, setDeliveryFilter] = useState<string>('Any');
  const [inStockOnly, setInStockOnly] = useState(false);
  const [sortBy, setSortBy] = useState('Relevance');

  const searchQuery = searchParams.get('search') || '';

  useEffect(() => {
    document.title = 'Buy N Build — 60 Min Construction Materials Delivery in Bangalore';
  }, []);

  const toggleWishlist = (id: string) => {
    setWishlist((prev) => (prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]));
  };

  // Delta-based so the existing +/- steppers keep working unchanged; the store
  // itself only knows absolute quantities.
  /**
   * Nobody sells this here, so the only honest action is to ask.
   *
   * Routed to the support desk that already exists rather than a phone number:
   * the one in the footer is invented, and an enquiry nobody receives is worse
   * than no button at all.
   */
  const setEnquiryFor = (sku: MaterialSKU) => {
    navigate(`/support?about=${encodeURIComponent(`${sku.brand} ${sku.name}`.trim())}`);
  };

  const addToCart = (sku: BuyableSKU, delta = 1) => {
    const existing = cart.find((i) => i.sku.id === sku.id);
    if (existing) {
      setQuantity(sku.id, existing.quantity + delta);
      return;
    }
    if (delta > 0) storeAddToCart(sku, Math.max(sku.minOrderQty || 1, delta));
  };

  const getCartQuantity = (skuId: string) => {
    const found = cart.find((i) => i.sku.id === skuId);
    return found ? found.quantity : 0;
  };

  const cartTotalPaise = cart.reduce((sum, item) => sum + item.sku.pricePaise * item.quantity, 0);
  const cartItemCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const freeDeliveryThresholdPaise = FREE_DELIVERY_THRESHOLD_PAISE;
  const remainingForFreeDelivery = Math.max(0, freeDeliveryThresholdPaise - cartTotalPaise);

  const clearAllFilters = () => {
    setSelectedCategory('All');
    setSelectedBrands([]);
    setDeliveryFilter('Any');
    setInStockOnly(false);
    setSearchParams(new URLSearchParams());
  };

  // Subcategory Roundels Data
  const materialCategories = [
    { label: 'Plywood', icon: '🪵', subtitle: 'BWP & HDHMR' },
    { label: 'Electrical', icon: '⚡', subtitle: 'Wires & Coils' },
    { label: 'Cement', icon: '🏭', subtitle: 'OPC 53 & PPC' },
    { label: 'Plumbing', icon: '🚰', subtitle: 'CPVC & Pipes' },
    { label: 'Paints', icon: '🎨', subtitle: 'Emulsion & Primer' },
    { label: 'Hardware', icon: '🔧', subtitle: 'Tools & Cutters' },
    { label: 'Kitchen & Bath', icon: '🥣', subtitle: 'Sinks & Fittings' },
    { label: 'Steel', icon: '🏗️', subtitle: 'TMT Rebars' },
  ];

  // Brand Options
  const availableBrands = [
    'UltraTech',
    'CenturyPly',
    'Polycab',
    'Finolex',
    'Action TESA',
    'Asian Paints',
    'Bosch',
    'Astral',
    'ACC',
    'Ambuja',
    'Jindal Panther',
    'Nirali',
  ];

  /**
   * One card per product, not per offer.
   *
   * The catalogue arrives one row per offer, so a bag of cement three sellers
   * stock came back as three near-identical cards — and a buyer never learned
   * the same cement was cheaper two cards down, which is the one thing a
   * marketplace is for. The cheapest offer represents the product; the rest are
   * on its page.
   */
  /** A product as the shelf shows it: cheapest offer, plus how many sellers. */
  type ShelfItem = MaterialSKU & { sellerCount: number };

  const shelf: ShelfItem[] = useMemo(
    () =>
      groupByProduct(catalogue).map((group) => ({
        ...(group.offers[0] as MaterialSKU),
        pricePaise: group.fromPricePaise,
        sellerCount: group.sellerCount,
      })),
    [catalogue],
  );

  // Filter Catalog Items
  const filteredProducts = shelf.filter((prod) => {
    // Search query
    if (
      searchQuery &&
      !prod.name.toLowerCase().includes(searchQuery.toLowerCase()) &&
      !prod.brand.toLowerCase().includes(searchQuery.toLowerCase()) &&
      !prod.category.toLowerCase().includes(searchQuery.toLowerCase())
    ) {
      return false;
    }

    // Category filter
    if (selectedCategory !== 'All' && prod.category !== selectedCategory) {
      return false;
    }

    // Brand filter
    if (selectedBrands.length > 0 && !selectedBrands.includes(prod.brand)) {
      return false;
    }

    // Delivery Speed filter
    if (deliveryFilter === 'Express' && !prod.deliveryTime?.includes('Express')) {
      return false;
    }

    // In Stock filter
    if (inStockOnly && !prod.inStock) {
      return false;
    }

    return true;
  }).sort((a, b) => {
    // Buyable before browsable, whatever else is asked for. A shop that leads
    // with six hundred things nobody can buy looks broken, however the rest of
    // the sort is set.
    if (a.isEnquiryOnly !== b.isEnquiryOnly) return a.isEnquiryOnly ? 1 : -1;

    // A product with no seller has no price to sort by. It goes last either
    // way, rather than sorting as if it were free.
    if (sortBy === 'PriceLowHigh' || sortBy === 'PriceHighLow') {
      if (a.pricePaise === null || b.pricePaise === null) {
        return (a.pricePaise === null ? 1 : 0) - (b.pricePaise === null ? 1 : 0);
      }
      return sortBy === 'PriceLowHigh'
        ? a.pricePaise - b.pricePaise
        : b.pricePaise - a.pricePaise;
    }
    if (sortBy === 'Rating') return (b.rating || 0) - (a.rating || 0);
    return 0;
  });

  // Compute Grid Items with Sponsored Product Insertions after every 6 organic items
  const activeSponsoredCampaigns = SPONSORED_PRODUCT_CAMPAIGNS.filter((c) => c.isActive);
  const gridItems: Array<{
    isSponsored?: boolean;
    adLabel?: 'Sponsored' | 'Ad';
    advertiserName?: string;
    prod: ShelfItem;
  }> = [];

  filteredProducts.forEach((prod, index) => {
    gridItems.push({ prod });

    if ((index + 1) % 6 === 0) {
      const sponsoredIndex = Math.floor(index / 6) % activeSponsoredCampaigns.length;
      const campaign = activeSponsoredCampaigns[sponsoredIndex];
      if (campaign) {
        // From the grouped shelf, so a sponsored card carries the same seller
        // count and cheapest price as the organic one for the same product.
        const sponsoredSku =
          shelf.find((m) => m.id === campaign.sponsoredProductId) || shelf[0];
        gridItems.push({
          isSponsored: true,
          adLabel: campaign.label,
          advertiserName: campaign.advertiserName,
          prod: sponsoredSku,
        });
      }
    }
  });

  return (
    <div
      className="bg-slate-50 min-h-screen pb-24 font-sans text-slate-900"
      data-testid="materials-page"
    >
      {/* Hidden Accessible H1 for Automated Route Test Suite */}
      <h1 className="sr-only">Construction Materials Marketplace</h1>

      {/* Top Banner Ribbon */}
      <div className="bg-brand-green text-brand-cream text-xs font-black py-2 px-4 text-center tracking-wide flex items-center justify-center gap-2">
        <span>⚡ 60-MINUTE EXPRESS DELIVERY IN BANGALORE</span>
        <span className="hidden md:inline">•</span>
        <span className="hidden md:inline">DIRECT MANUFACTURER WARRANTY</span>
        <span className="hidden md:inline">•</span>
        <span className="hidden md:inline">FACTORY DIRECT PRICES</span>
      </div>

      {/* Primary Header & Search Bar */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-40 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 md:px-8 py-3 flex flex-col md:flex-row items-center justify-between gap-4">
          {/* Logo & Delivery Location Tag */}
          <div className="flex items-center gap-4 w-full md:w-auto justify-between md:justify-start">
            <div className="flex items-center gap-2">
              <span className="text-slate-950 font-black text-xl tracking-tighter">Materials</span>
            </div>

            {/* Pincode Selector Pill */}
            <div className="flex items-center gap-1.5 bg-slate-100 px-3 py-1.5 rounded-full border border-slate-200 text-xs">
              <span className="text-emerald-600 font-bold">📍</span>
              <span className="font-bold text-slate-700">Delivering to:</span>
              <input
                type="text"
                value={deliveryPincode}
                onChange={(e) => setDeliveryPincode(e.target.value)}
                maxLength={6}
                className="w-16 bg-transparent font-black text-slate-900 text-xs focus:outline-none underline decoration-emerald-500 decoration-2"
              />
              <span className="text-[10px] font-extrabold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full">
                60 Min Active
              </span>
            </div>
          </div>

          {/* Search Bar Input */}
          <div className="w-full md:max-w-xl relative">
            <div className="flex items-center gap-2 bg-slate-100 rounded-2xl px-4 py-2.5 border border-slate-200 focus-within:border-brand-ink focus-within:bg-white transition-all shadow-sm">
              <span className="text-slate-400 text-sm">🔍</span>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchParams(e.target.value ? { search: e.target.value } : {})}
                placeholder="Search Cement, CenturyPly, Polycab wire, Asian Paints, Sinks..."
                className="w-full bg-transparent text-xs md:text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchParams({})}
                  className="text-slate-400 hover:text-slate-600 font-bold text-xs cursor-pointer"
                >
                  ✕
                </button>
              )}
            </div>
          </div>

          {/* Quick Cart Trigger Button */}
          <div className="hidden md:flex items-center gap-3">
            <button
              type="button"
              onClick={() => setIsCartDrawerOpen(true)}
              className="bg-brand-ink hover:bg-slate-950 text-white px-4 py-2.5 rounded-2xl font-black text-xs flex items-center gap-2.5 transition-colors shadow-sm cursor-pointer border-none"
            >
              <span className="text-base">🛒</span>
              <span>Cart</span>
              {cartItemCount > 0 && (
                <span className="bg-brand-gold text-slate-950 px-2 py-0.5 rounded-full text-[11px] font-black">
                  {cartItemCount}
                </span>
              )}
              {cartTotalPaise > 0 && (
                <span className="text-emerald-200 border-l border-emerald-800 pl-2 font-bold">
                  {formatINR(cartTotalPaise)}
                </span>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Ad Banner Section */}
      {(() => {
        const fallbackAd = {
          id: 'ad-fallback',
          title: 'Genuine Construction & Interior Materials Delivered in 60 Minutes.',
          subtitle:
            'Order UltraTech Cement, CenturyPly, Polycab Wires, Asian Paints, and Sinks directly to your site in Bangalore with QR-verified authenticity certificates.',
          badgeText: '⚡ INSTANT SITE DELIVERY',
          ctaText: 'Get Wholesale Quote',
          ctaLink: '#quote',
          bgType: 'gradient' as const,
          bgValue: 'from-brand-ink via-emerald-900 to-slate-950',
          advertiserName: 'Buy N Build Direct',
        };

        const adsToShow = activeMaterialsHeroAds.length > 0 ? activeMaterialsHeroAds : [fallbackAd];
        const activeAd = adsToShow[currentAdIndex % adsToShow.length];

        return (
          <section className="relative bg-slate-900 text-white overflow-hidden">
            {/* Background Layer */}
            {activeAd.bgType === 'video' ? (
              <video
                src={activeAd.bgValue}
                autoPlay
                loop
                muted
                playsInline
                className="absolute inset-0 w-full h-full object-cover opacity-45 pointer-events-none"
              />
            ) : activeAd.bgType === 'image' ? (
              <img
                src={activeAd.bgValue}
                alt={activeAd.title}
                className="absolute inset-0 w-full h-full object-cover opacity-35 pointer-events-none"
              />
            ) : (
              <div
                className={`absolute inset-0 bg-gradient-to-br ${activeAd.bgValue} opacity-95`}
              />
            )}

            <div className="absolute inset-0 bg-gradient-to-r from-slate-950/80 via-slate-950/40 to-transparent pointer-events-none" />

            <div className="relative z-10 max-w-7xl mx-auto px-4 md:px-8 py-10 flex items-center justify-between gap-8">
              {/* Ad Content */}
              <div className="space-y-3 max-w-2xl">
                {activeAd.advertiserName && (
                  <span className="bg-amber-400/20 text-amber-300 border border-amber-300/30 text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full backdrop-blur-sm inline-block">
                    📢 Sponsored by {activeAd.advertiserName}
                  </span>
                )}
                <h2 className="font-heading font-black text-2xl md:text-3xl tracking-tight leading-tight">
                  {activeAd.title}
                </h2>
                <p className="text-slate-300 text-xs md:text-sm font-medium leading-relaxed max-w-xl">
                  {activeAd.subtitle}
                </p>
                <a
                  href={activeAd.ctaLink}
                  onClick={() => {
                    if ('id' in activeAd && typeof activeAd.id === 'string') {
                      incrementClick(activeAd.id);
                    }
                  }}
                  className="inline-flex items-center gap-2 bg-amber-400 hover:bg-amber-500 text-brand-ink font-black text-xs px-5 py-2.5 rounded-xl transition-colors no-underline shadow-sm mt-1"
                >
                  {activeAd.ctaText || 'Learn More'}
                  <span>→</span>
                </a>
              </div>

              {/* Ad Carousel Dots */}
              {activeMaterialsHeroAds.length > 1 && (
                <div className="hidden md:flex flex-col items-center gap-2">
                  {activeMaterialsHeroAds.map((ad, idx) => (
                    <button
                      key={ad.id}
                      type="button"
                      onClick={() => setCurrentAdIndex(idx)}
                      className={`w-2.5 h-2.5 rounded-full transition-all cursor-pointer border-none ${
                        currentAdIndex % activeMaterialsHeroAds.length === idx
                          ? 'bg-amber-400 h-6'
                          : 'bg-white/40 hover:bg-white/70'
                      }`}
                      title={ad.title}
                    />
                  ))}
                </div>
              )}
            </div>
          </section>
        );
      })()}

      {/* Subcategory Highlight Grid */}
      <section className="bg-white border-b border-slate-200 py-6 px-4 md:px-8">
        <div className="max-w-7xl mx-auto space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-heading font-black text-base text-slate-900 uppercase tracking-wide">
              Explore Building Categories
            </h3>
            {selectedCategory !== 'All' && (
              <button
                type="button"
                onClick={() => setSelectedCategory('All')}
                className="text-xs font-bold text-emerald-800 hover:underline cursor-pointer"
              >
                View All Categories
              </button>
            )}
          </div>

          <div className="grid grid-cols-4 sm:grid-cols-4 md:grid-cols-8 gap-3">
            {materialCategories.map((cat) => {
              const isSelected = selectedCategory === cat.label;
              return (
                <button
                  key={cat.label}
                  type="button"
                  onClick={() => setSelectedCategory(isSelected ? 'All' : cat.label)}
                  className={`p-3 rounded-2xl text-center transition-all cursor-pointer border flex flex-col items-center justify-center gap-1.5 ${
                    isSelected
                      ? 'bg-brand-ink text-white border-brand-ink shadow-md scale-105'
                      : 'bg-slate-50 hover:bg-slate-100 text-slate-800 border-slate-200'
                  }`}
                >
                  <div
                    className={`w-12 h-12 rounded-full flex items-center justify-center text-2xl ${
                      isSelected ? 'bg-white/20' : 'bg-white border border-slate-200'
                    }`}
                  >
                    {cat.icon}
                  </div>
                  <span className="font-black text-xs leading-tight block">{cat.label}</span>
                  <span
                    className={`text-[9px] font-semibold block ${
                      isSelected ? 'text-emerald-200' : 'text-slate-400'
                    }`}
                  >
                    {cat.subtitle}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Sponsored Banner Placement (Immediately after Categories) */}
      <SponsoredBanner campaign={SPONSORED_BANNERS.find((b) => b.isActive)} />

      {/* Main 2-Column Catalog & Filter Layout */}
      <div className="max-w-7xl mx-auto px-4 md:px-8 py-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left Sidebar Filters */}
        <aside className="lg:col-span-3 space-y-6 bg-white p-5 rounded-3xl border border-slate-200 shadow-sm h-fit">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="font-heading font-black text-base text-slate-900">Filter Materials</h2>
            <button
              type="button"
              onClick={clearAllFilters}
              className="text-xs font-bold text-brand-ink hover:underline cursor-pointer"
            >
              Reset Filters
            </button>
          </div>

          {/* Delivery Speed Filter */}
          <div className="space-y-3 pb-4 border-b border-slate-100">
            <h3 className="text-xs font-black text-slate-900 uppercase tracking-wider">
              Delivery Speed
            </h3>
            <div className="space-y-2 text-xs font-semibold text-slate-700">
              {[
                { id: 'Any', label: 'All Delivery Options' },
                { id: 'Express', label: '⚡ 60-Minute Express Only' },
              ].map((opt) => (
                <label
                  key={opt.id}
                  className="flex items-center gap-2.5 cursor-pointer hover:text-slate-900"
                >
                  <input
                    type="radio"
                    name="deliverySpeed"
                    checked={deliveryFilter === opt.id}
                    onChange={() => setDeliveryFilter(opt.id)}
                    className="w-4 h-4 text-brand-ink focus:ring-brand-ink"
                  />
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>
          </div>

          {/* In Stock Only Switch */}
          <div className="pb-4 border-b border-slate-100">
            <label className="flex items-center justify-between cursor-pointer">
              <span className="text-xs font-black text-slate-900">In Stock at Hub Only</span>
              <input
                type="checkbox"
                checked={inStockOnly}
                onChange={(e) => setInStockOnly(e.target.checked)}
                className="w-4 h-4 text-brand-ink rounded focus:ring-brand-ink"
              />
            </label>
          </div>

          {/* Brand Filter */}
          <div className="space-y-3">
            <h3 className="text-xs font-black text-slate-900 uppercase tracking-wider">
              Verified Brand
            </h3>
            <div className="space-y-2 text-xs font-semibold text-slate-700 max-h-60 overflow-y-auto pr-1">
              {availableBrands.map((brandName) => {
                const isChecked = selectedBrands.includes(brandName);
                return (
                  <label
                    key={brandName}
                    className="flex items-center justify-between cursor-pointer hover:text-slate-900"
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() =>
                          setSelectedBrands((prev) =>
                            isChecked ? prev.filter((b) => b !== brandName) : [...prev, brandName],
                          )
                        }
                        className="w-4 h-4 rounded text-brand-ink focus:ring-brand-ink"
                      />
                      <span>{brandName}</span>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>
        </aside>

        {/* Right Product Grid Area */}
        <main className="lg:col-span-9 space-y-6">
          {/* Top Results Toolbar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-4 rounded-3xl border border-slate-200 shadow-sm">
            <div>
              <h3 className="font-heading font-black text-base text-slate-900">
                Buy N Build Direct Material Catalog
              </h3>
              <p className="text-xs text-slate-500 font-semibold mt-0.5">
                Showing {filteredProducts.length} verified products for {deliveryPincode}{' '}
                (Bangalore)
              </p>
            </div>

            {/* Sort Selector */}
            <div className="flex items-center gap-2">
              <span className="text-xs font-extrabold text-slate-500">Sort by:</span>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-bold text-slate-900 focus:outline-none cursor-pointer"
              >
                <option value="Relevance">Relevance</option>
                <option value="PriceLowHigh">Price: Low to High</option>
                <option value="PriceHighLow">Price: High to Low</option>
                <option value="Rating">Highest Customer Rating</option>
              </select>
            </div>
          </div>

          {/* Product Cards Grid */}
          {isCatalogueLoading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-6">
              <Skeleton variant="rectangular" className="h-80 rounded-3xl" />
              <Skeleton variant="rectangular" className="h-80 rounded-3xl" />
              <Skeleton variant="rectangular" className="h-80 rounded-3xl" />
            </div>
          ) : catalogueError ? (
            <div
              role="alert"
              data-testid="catalogue-error"
              className="p-5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 text-sm font-bold"
            >
              {catalogueError}
            </div>
          ) : filteredProducts.length === 0 ? (
            <EmptyState
              title="No Construction Materials Found"
              description={`No materials match your filters or query "${searchQuery}".`}
            />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-6">
              {(() => {
                const activeSponsoredCampaigns = SPONSORED_PRODUCT_CAMPAIGNS.filter(
                  (c) => c.isActive,
                );
                const gridItems: Array<{
                  isSponsored?: boolean;
                  adLabel?: 'Sponsored' | 'Ad';
                  advertiserName?: string;
                  prod: ShelfItem;
                }> = [];

                filteredProducts.forEach((prod, index) => {
                  gridItems.push({ prod });

                  if ((index + 1) % 6 === 0) {
                    const sponsoredIndex = Math.floor(index / 6) % activeSponsoredCampaigns.length;
                    const campaign = activeSponsoredCampaigns[sponsoredIndex];
                    if (campaign) {
                      const sponsoredSku =
                        shelf.find((m) => m.id === campaign.sponsoredProductId) || shelf[0];
                      gridItems.push({
                        isSponsored: true,
                        adLabel: campaign.label,
                        advertiserName: campaign.advertiserName,
                        prod: sponsoredSku,
                      });
                    }
                  }
                });
                return gridItems;
              })().map((item, itemIdx) => {
                const { prod, isSponsored, adLabel, advertiserName } = item;
                const qtyInCart = getCartQuantity(prod.id);
                const isWishlisted = wishlist.includes(prod.id);
                return (
                  <div
                    key={`${prod.id}-${itemIdx}`}
                    className={`bg-white rounded-3xl border overflow-hidden flex flex-col justify-between hover:shadow-md transition-shadow group ${
                      isSponsored
                        ? 'border-amber-300/80 shadow-sm bg-amber-50/10'
                        : 'border-slate-200/90 shadow-sm'
                    }`}
                  >
                    {/* Studio Image Header */}
                    <div className="relative bg-surface h-52 w-full flex items-center justify-center p-4">
                      {isSponsored ? (
                        <div className="absolute top-3 left-3 z-10">
                          <SponsoredProductBadge label={adLabel} advertiserName={advertiserName} />
                        </div>
                      ) : (
                        prod.badge && (
                          <span className="absolute top-3 left-3 z-10 bg-brand-ink text-white text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full shadow-sm">
                            {prod.badge}
                          </span>
                        )
                      )}

                      <button
                        type="button"
                        onClick={() => toggleWishlist(prod.id)}
                        className="absolute top-3 right-3 z-10 w-8 h-8 rounded-full bg-white/90 backdrop-blur-sm shadow-sm flex items-center justify-center text-xs hover:bg-white cursor-pointer"
                        aria-label="Wishlist"
                      >
                        {isWishlisted ? '❤️' : '🤍'}
                      </button>

                      {prod.imageUrl ? (
                        <Link
                          to={`/materials/${prod.id}`}
                          aria-label={`View details for ${prod.name}`}
                          className="flex h-full w-full items-center justify-center"
                        >
                          <img
                            src={prod.imageUrl}
                            alt={prod.name}
                            className="max-h-44 object-contain drop-shadow-sm group-hover:scale-105 transition-transform duration-300"
                          />
                        </Link>
                      ) : (
                        <Link
                          to={`/materials/${prod.id}`}
                          aria-label={`View details for ${prod.name}`}
                          className="flex h-full w-full items-center justify-center"
                        >
                          {/* No photograph yet. A monogram reads as a product
                              awaiting its picture; six hundred identical parcel
                              emoji read as a broken page. */}
                          <span
                            aria-hidden
                            className="flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-200/70 font-heading text-2xl font-black text-slate-400"
                          >
                            {prod.name.trim().charAt(0).toUpperCase()}
                          </span>
                        </Link>
                      )}

                      {/* QR Verified Badge Overlay */}
                      {prod.qrVerified && (
                        <span className="absolute bottom-2 right-2 bg-emerald-100/90 backdrop-blur-sm text-emerald-900 border border-emerald-300 text-[10px] font-black px-2 py-0.5 rounded-lg flex items-center gap-1">
                          <span>🛡️</span>
                          <span>Manufacturer Direct</span>
                        </span>
                      )}
                    </div>

                    {/* Card Details Body */}
                    <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                            {prod.brand === 'Unbranded' ? prod.category : prod.brand}
                          </span>
                          {prod.rating && (
                            <span className="text-[11px] font-extrabold text-slate-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full flex items-center gap-1">
                              <span>⭐</span>
                              <span>{prod.rating}</span>
                              <span className="text-slate-400 font-normal">
                                ({prod.reviewCount})
                              </span>
                            </span>
                          )}
                        </div>

                        <h3 className="font-heading font-black text-sm text-slate-900 leading-snug line-clamp-2">
                          <Link
                            to={`/materials/${prod.id}`}
                            className="transition-colors hover:text-primary"
                          >
                            {prod.name}
                          </Link>
                        </h3>
                        <p className="text-xs text-slate-500 font-medium line-clamp-1">
                          {prod.specification}
                        </p>
                      </div>

                      {/* Pricing Row & Delivery Tag */}
                      <div className="space-y-3 pt-2 border-t border-slate-100">
                        <div className="flex items-baseline justify-between">
                          <div className="flex items-baseline gap-2">
                            <span className="text-xl font-black font-heading text-slate-900">
                              {prod.pricePaise === null ? (
                                'Price on request'
                              ) : (
                                <>
                                  {/* "from" only when there is something to be
                                      cheaper than. On a single-seller product
                                      it would imply a choice that is not there. */}
                                  {prod.sellerCount > 1 && (
                                    <span className="mr-1 text-xs font-bold text-slate-500">
                                      from
                                    </span>
                                  )}
                                  {formatINR(prod.pricePaise)}
                                </>
                              )}
                            </span>
                            {prod.pricePaise !== null && prod.mrpPaise && (
                              <span className="text-xs text-slate-400 line-through font-semibold">
                                {formatINR(prod.mrpPaise)}
                              </span>
                            )}
                          </div>
                          {prod.discountPercent && (
                            <span className="text-[10px] font-black text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md">
                              {prod.discountPercent}% OFF
                            </span>
                          )}
                        </div>

                        <div className="text-[11px] font-extrabold text-emerald-700 flex items-center gap-1">
                          {prod.isEnquiryOnly ? (
                            <span className="text-slate-500">No seller in your area yet</span>
                          ) : prod.sellerCount > 1 ? (
                            // The reason to open the page: somebody else may be
                            // cheaper, and the card cannot show three prices.
                            <span className="text-slate-600">
                              {prod.sellerCount} sellers · compare prices
                            </span>
                          ) : (
                            <>
                              <span>⚡</span>
                              <span>{prod.deliveryTime || 'Direct Depot Dispatch'}</span>
                            </>
                          )}
                        </div>

                        {/* No seller, so no basket. Asking is the only honest action. */}
                        {prod.isEnquiryOnly || !isBuyable(prod) ? (
                          <button
                            type="button"
                            onClick={() => setEnquiryFor(prod)}
                            className="w-full bg-white hover:bg-slate-50 text-brand-ink border border-slate-300 font-black text-xs py-3 rounded-2xl transition-colors flex items-center justify-center gap-2 cursor-pointer"
                          >
                            <span>Get a quote</span>
                          </button>
                        ) : qtyInCart > 0 ? (
                          <div className="flex items-center justify-between bg-slate-100 p-1.5 rounded-2xl">
                            <button
                              type="button"
                              onClick={() => addToCart(prod, -1)}
                              className="w-9 h-9 rounded-xl bg-white font-black text-slate-800 shadow-sm hover:bg-slate-50 cursor-pointer text-sm"
                            >
                              -
                            </button>
                            <span className="font-heading font-black text-sm text-slate-900 px-3">
                              {qtyInCart}
                            </span>
                            <button
                              type="button"
                              onClick={() => addToCart(prod, 1)}
                              className="w-9 h-9 rounded-xl bg-white font-black text-slate-800 shadow-sm hover:bg-slate-50 cursor-pointer text-sm"
                            >
                              +
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => addToCart(prod, prod.minOrderQty || 1)}
                            className="w-full bg-brand-ink hover:bg-slate-950 text-white font-black text-xs py-3 rounded-2xl transition-colors shadow-sm flex items-center justify-center gap-2 cursor-pointer border-none"
                          >
                            <span>🛒</span>
                            <span>Add to Order</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </main>
      </div>

      {/* Featured Brands / Partners Section */}
      <FeaturedBrands campaigns={FEATURED_BRAND_CAMPAIGNS} />

      {/* Floating Mobile Cart Trigger Bar */}
      {cartItemCount > 0 && (
        <div className="fixed bottom-4 left-4 right-4 md:hidden z-40">
          <button
            type="button"
            onClick={() => setIsCartDrawerOpen(true)}
            className="w-full bg-brand-ink text-white py-3.5 px-6 rounded-2xl font-black text-sm flex items-center justify-between shadow-2xl border border-emerald-800 cursor-pointer"
          >
            <div className="flex items-center gap-2">
              <span className="bg-brand-gold text-slate-950 px-2.5 py-0.5 rounded-full text-xs font-black">
                {cartItemCount} items
              </span>
              <span>View Cart</span>
            </div>
            <span className="text-brand-gold text-base">{formatINR(cartTotalPaise)} →</span>
          </button>
        </div>
      )}

      {/* Slide-over Cart Drawer */}
      {isCartDrawerOpen && (
        <div className="fixed inset-0 z-50 overflow-hidden bg-slate-900/60 backdrop-blur-sm flex justify-end">
          <div className="bg-white w-full max-w-md h-full shadow-2xl flex flex-col justify-between transform transition-transform animate-in slide-in-from-right duration-200">
            {/* Drawer Header */}
            <div className="p-5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-2">
                <span className="text-xl">🛒</span>
                <h3 className="font-heading font-black text-lg text-slate-900">Your Order</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsCartDrawerOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-200 hover:bg-slate-300 font-bold text-slate-700 flex items-center justify-center text-sm cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Free Delivery Progress Banner */}
            <div className="bg-emerald-50 border-b border-emerald-100 p-4 text-xs font-bold text-emerald-900 space-y-1.5">
              {remainingForFreeDelivery > 0 ? (
                <p>
                  Add{' '}
                  <span className="font-black text-brand-ink">
                    {formatINR(remainingForFreeDelivery)}
                  </span>{' '}
                  more for <span className="underline">FREE 60-Min Express Delivery</span>!
                </p>
              ) : (
                <p className="flex items-center gap-1 text-emerald-800">
                  <span>🎉</span>
                  <span>You qualified for FREE 60-Minute Express Site Delivery!</span>
                </p>
              )}
              <div className="w-full bg-emerald-200 h-2 rounded-full overflow-hidden">
                <div
                  className="bg-brand-ink h-full transition-all duration-300"
                  style={{
                    width: `${Math.min(100, (cartTotalPaise / freeDeliveryThresholdPaise) * 100)}%`,
                  }}
                />
              </div>
            </div>

            {/* Cart Items List */}
            <div className="flex-1 overflow-y-auto p-5 divide-y divide-slate-100">
              {cart.length === 0 ? (
                <div className="text-center py-12 space-y-3">
                  <span className="text-5xl block">🛒</span>
                  <p className="font-bold text-slate-700 text-sm">Your order cart is empty.</p>
                  <p className="text-xs text-slate-400">
                    Add UltraTech cement, CenturyPly, or Polycab wires for 60-min delivery.
                  </p>
                </div>
              ) : (
                cart.map((item) => (
                  <div key={item.sku.id} className="py-4 flex gap-3 items-center">
                    {item.sku.imageUrl ? (
                      <img
                        src={item.sku.imageUrl}
                        alt={item.sku.name}
                        className="w-14 h-14 object-contain bg-slate-50 p-1 rounded-xl border border-slate-200 shrink-0"
                      />
                    ) : (
                      <div
                        aria-hidden
                        className="w-14 h-14 bg-slate-100 rounded-xl flex items-center justify-center font-heading text-lg font-black text-slate-400 shrink-0"
                      >
                        {item.sku.name.trim().charAt(0).toUpperCase()}
                      </div>
                    )}
                    <div className="flex-1 space-y-1">
                      <h4 className="font-bold text-xs text-slate-900 leading-snug line-clamp-1">
                        {item.sku.name}
                      </h4>
                      <p className="text-[11px] text-slate-500 font-semibold">
                        {formatINR(item.sku.pricePaise)} / {item.sku.unit}
                      </p>

                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => addToCart(item.sku, -1)}
                          className="w-6 h-6 rounded bg-slate-200 font-black text-slate-700 text-xs"
                        >
                          -
                        </button>
                        <span className="font-mono font-bold text-xs text-slate-900">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => addToCart(item.sku, 1)}
                          className="w-6 h-6 rounded bg-slate-200 font-black text-slate-700 text-xs"
                        >
                          +
                        </button>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="font-black text-xs text-slate-900 block">
                        {formatINR(item.sku.pricePaise * item.quantity)}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Drawer Footer & Checkout */}
            {cart.length > 0 && (
              <div className="p-5 border-t border-slate-200 bg-slate-50 space-y-4">
                {/* Delivery Time Slot Selector */}
                <div className="space-y-1.5">
                  <label className="text-xs font-black text-slate-700 block">
                    Choose Delivery Window:
                  </label>
                  <select
                    value={deliverySlot}
                    onChange={(e) => setDeliverySlot(e.target.value)}
                    className="w-full bg-white border border-slate-300 rounded-xl p-2 text-xs font-bold text-slate-900 focus:outline-none"
                  >
                    <option value="60-Min Instant Express">
                      ⚡ 60-Min Instant Express (560001)
                    </option>
                    <option value="Today by 5:00 PM">Today by 5:00 PM Slot</option>
                    <option value="Tomorrow Morning 9 AM">Tomorrow Morning 9:00 AM</option>
                  </select>
                </div>

                <div className="flex justify-between items-center text-base font-black text-slate-900 pt-1">
                  <span>Total Payable:</span>
                  <span className="text-brand-ink text-xl font-heading">
                    {formatINR(cartTotalPaise)}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setIsCartDrawerOpen(false);
                    navigate('/checkout');
                  }}
                  className="w-full bg-brand-ink hover:bg-slate-950 text-white font-black py-3.5 rounded-2xl text-xs flex items-center justify-center gap-2 shadow-md cursor-pointer border-none"
                >
                  <span>⚡</span>
                  <span>Proceed to checkout</span>
                </button>

                <button
                  type="button"
                  onClick={clearCart}
                  className="w-full text-xs font-bold text-slate-500 hover:text-slate-800 bg-transparent border-none cursor-pointer"
                >
                  Empty cart
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
