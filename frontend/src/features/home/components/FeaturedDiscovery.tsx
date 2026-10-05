import { useEffect, useState } from 'react';
import { useSelectedPlace } from '../../../lib/locationStore';
import { Link, useNavigate } from 'react-router';
import { Card } from '@buybuild/ui/Card';
import { Badge } from '@buybuild/ui/Badge';
import { Button } from '@buybuild/ui/Button';
import { ContactPanel } from '@buybuild/ui/ContactPanel';
import type { ContactState } from '@buybuild/ui/ContactPanel';
import { revealContact } from '../../../lib/reveals.client';
import { fetchCatalogue } from '../../orders/orders.client';
import { searchListings } from '../../properties/listings.search';
import { searchProviders } from '../../services/providers.search';
import {
  FEATURED_COUNT,
  toFeaturedMaterial,
  toFeaturedProperty,
  toFeaturedService,
} from '../featured';
import type { FeaturedMaterial, FeaturedProperty, FeaturedService } from '../types';
import { formatINR, formatArea } from '../../../lib/formatters';
import { HomepageHomeLoanAd } from './HomepageHomeLoanAd';
import {
  HOMEPAGE_PROPERTY_FINANCE_ADS,
  HOMEPAGE_SPONSORED_DISCOVERY,
} from '../ads/homepageAdFixtures';

export function FeaturedDiscovery() {
  const navigate = useNavigate();
  const [materials, setMaterials] = useState<FeaturedMaterial[]>([]);
  const [propertiesState, setPropertiesState] = useState<FeaturedProperty[]>([]);
  const [servicesState, setServicesState] = useState<FeaturedService[]>([]);
  const [revealError, setRevealError] = useState('');

  const place = useSelectedPlace();

  useEffect(() => {
    let isCurrent = true;

    // Three independent sections. One failing must not blank the other two, so
    // each settles on its own and an empty list simply renders no cards.
    void fetchCatalogue(place.pincode)
      .then(
        (skus) =>
          isCurrent &&
          setMaterials(
            // A shop window shows things you can buy. Most of the catalogue has
            // no seller yet and is browsable as an enquiry, which is right on
            // the materials page and wrong on the home page.
            skus
              .filter((sku) => sku.offerId !== null)
              .slice(0, FEATURED_COUNT)
              .map(toFeaturedMaterial),
          ),
      )
      .catch(() => undefined);

    void searchListings({ limit: FEATURED_COUNT })
      .then(
        (found) =>
          isCurrent &&
          setPropertiesState(found.items.slice(0, FEATURED_COUNT).map(toFeaturedProperty)),
      )
      .catch(() => undefined);

    void searchProviders({})
      .then(
        (found) =>
          isCurrent &&
          setServicesState(found.items.slice(0, FEATURED_COUNT).map(toFeaturedService)),
      )
      .catch(() => undefined);

    return () => {
      isCurrent = false;
    };
    // Refetched when the buyer moves, so the homepage does not keep showing
    // materials from the place they just left.
  }, [place.pincode]);

  /**
   * Asks the server for a contact number, spending one of the month's reveals.
   *
   * This used to answer by inventing "+91 98450 99887" and showing it as a
   * verified owner's number. A signed-out visitor is sent to sign in, because
   * an allowance has to belong to an account.
   */
  const reveal = async (
    subjectType: 'listing' | 'provider',
    subjectCode: string,
    apply: (contactState: ContactState) => void,
  ) => {
    setRevealError('');
    try {
      const revealed = await revealContact(subjectType, subjectCode);
      apply({
        status: 'unlocked',
        phone: revealed.phone,
        revealQuotaRemaining: revealed.revealsRemaining,
      });
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Could not reveal this contact.';
      if (/sign in/i.test(message)) {
        navigate('/auth?redirect=%2F');
        return;
      }
      setRevealError(message);
    }
  };

  const revealProperty = (subjectCode: string) =>
    void reveal('listing', subjectCode, (contactState) =>
      setPropertiesState((prev) =>
        prev.map((item) => (item.id === subjectCode ? { ...item, contactState } : item)),
      ),
    );

  const revealService = (subjectCode: string) =>
    void reveal('provider', subjectCode, (contactState) =>
      setServicesState((prev) =>
        prev.map((item) => (item.id === subjectCode ? { ...item, contactState } : item)),
      ),
    );

  return (
    <section className="py-16 px-4 sm:px-6 lg:px-8 bg-white border-t border-b border-slate-200 space-y-16">
      {revealError && (
        <div
          role="alert"
          className="max-w-7xl mx-auto p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 text-sm font-bold"
        >
          {revealError}
        </div>
      )}
      <div className="max-w-7xl mx-auto space-y-8">
        {/* Section Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h2 className="font-heading text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              Explore the Marketplace
            </h2>
            <p className="text-sm text-slate-500 font-medium mt-1">
              Top rated items across our categories
            </p>
          </div>

          <Link
            to="/properties"
            className="text-xs font-extrabold text-slate-700 hover:text-slate-900 flex items-center gap-1"
          >
            <span>View All</span>
            <span>→</span>
          </Link>
        </div>

        {/* 3 Marketplace Cards Grid in Requested Order: Property 1st, Material 2nd, Service 3rd */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Card 1: Property */}
          <Card className="p-0 overflow-hidden flex flex-col bg-white border border-slate-200 hover:shadow-lg transition-shadow">
            <div className="relative h-48 w-full bg-slate-100 overflow-hidden">
              <img
                src="/prestige_high_fields.jpg"
                alt="Prestige High Fields"
                className="w-full h-full object-cover"
              />
              <div className="absolute top-3 left-3 flex gap-2">
                <Badge
                  variant="secondary"
                  className="bg-slate-900/80 backdrop-blur-sm text-white font-bold text-[10px] uppercase tracking-wider"
                >
                  🏠 Property
                </Badge>
              </div>
              <div className="absolute bottom-3 right-3">
                <span className="bg-amber-500 text-brand-ink text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded shadow">
                  Verified
                </span>
              </div>
            </div>

            <div className="p-5 flex flex-col flex-1 justify-between space-y-4">
              <div>
                <h3 className="font-heading font-extrabold text-lg text-slate-900">
                  Prestige High Fields
                </h3>
                <p className="text-xs text-slate-500 font-medium mt-1">
                  📍 Gokul Road, Hubballi–Dharwad
                </p>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                <div>
                  <span className="text-lg font-black font-heading text-slate-900">₹1.8 Cr</span>
                  <span className="text-xs text-slate-500 font-medium"> onwards</span>
                </div>

                <Link to="/properties">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-xs font-bold text-slate-800 hover:bg-slate-100"
                  >
                    View Details
                  </Button>
                </Link>
              </div>
            </div>
          </Card>

          {/* Card 2: Material */}
          <Card className="p-0 overflow-hidden flex flex-col bg-white border border-slate-200 hover:shadow-lg transition-shadow">
            <div className="relative h-48 w-full bg-slate-100 overflow-hidden">
              <img
                src="/ultratech_cement_bags.jpg"
                alt="UltraTech Super Cement"
                className="w-full h-full object-cover"
              />
              <div className="absolute top-3 left-3">
                <Badge
                  variant="primary"
                  className="bg-slate-900/80 backdrop-blur-sm text-white font-bold text-[10px] uppercase tracking-wider"
                >
                  📦 Material
                </Badge>
              </div>
            </div>

            <div className="p-5 flex flex-col flex-1 justify-between space-y-4">
              <div>
                <h3 className="font-heading font-extrabold text-lg text-slate-900">
                  UltraTech Super Cement
                </h3>
                <p className="text-xs text-slate-500 font-medium mt-1">50kg bag • OPC 53 Grade</p>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                <div>
                  <span className="text-xl font-black font-heading text-slate-900">₹380</span>
                  <span className="text-xs text-slate-500 font-medium"> / bag</span>
                </div>

                <Link to="/materials">
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-9 h-9 rounded-full p-0 flex items-center justify-center text-slate-800 border-slate-300 hover:bg-slate-100"
                    title="Add to Cart"
                  >
                    🛒
                  </Button>
                </Link>
              </div>
            </div>
          </Card>

          {/* Card 3: Service */}
          <Card className="p-0 overflow-hidden flex flex-col bg-white border border-slate-200 hover:shadow-lg transition-shadow">
            <div className="relative h-48 w-full bg-slate-100 overflow-hidden">
              <img
                src="/buildright_architects.jpg"
                alt="BuildRight Architects"
                className="w-full h-full object-cover"
              />
              <div className="absolute top-3 left-3">
                <Badge
                  variant="secondary"
                  className="bg-slate-900/80 backdrop-blur-sm text-white font-bold text-[10px] uppercase tracking-wider"
                >
                  🛠️ Service
                </Badge>
              </div>
            </div>

            <div className="p-5 flex flex-col flex-1 justify-between space-y-4">
              <div>
                <h3 className="font-heading font-extrabold text-lg text-slate-900">
                  BuildRight Architects
                </h3>
                <p className="text-xs text-amber-600 font-extrabold mt-1">
                  ⭐ 4.9 <span className="text-slate-500 font-medium">(124 reviews)</span>
                </p>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                <span className="text-xs font-semibold text-slate-600 bg-slate-100 px-2.5 py-1 rounded">
                  Turnkey Contracting
                </span>

                <Link to="/services">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-xs font-bold text-slate-800 hover:bg-slate-100"
                  >
                    Book Consult
                  </Button>
                </Link>
              </div>
            </div>
          </Card>
        </div>
      </div>

      {/* Featured Items Suite with Images & Contact Panels */}
      <div className="max-w-7xl mx-auto space-y-12 pt-8 border-t border-slate-100">
        {/* Featured Properties Suite */}
        <div>
          <h3 className="font-heading text-xl font-bold text-slate-900 mb-6">
            Featured Property Listings
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {propertiesState.map((prop) => (
              <div key={prop.id} className="flex flex-col gap-4">
                <Card className="p-0 overflow-hidden flex flex-col bg-white border border-slate-200">
                  {prop.imageUrl && (
                    <div className="relative h-52 w-full bg-slate-100 overflow-hidden">
                      <img
                        src={prop.imageUrl}
                        alt={prop.title}
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute top-3 left-3">
                        <Badge variant={prop.propertyType === 'Buy' ? 'primary' : 'neutral'}>
                          For {prop.propertyType}
                        </Badge>
                      </div>
                      <div className="absolute top-3 right-3 bg-white/90 backdrop-blur-sm text-slate-900 px-2.5 py-1 rounded-full text-xs font-bold shadow-sm">
                        📍 {prop.locality}, {prop.city}
                      </div>
                    </div>
                  )}
                  <div className="p-5 flex flex-col space-y-3">
                    <h4 className="font-heading font-bold text-lg text-slate-900">{prop.title}</h4>
                    <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs text-slate-500">
                      <span className="font-medium">
                        {prop.areaSqft === null ? '' : formatArea(prop.areaSqft)}
                      </span>
                      <span className="font-extrabold text-slate-900 text-lg">
                        {formatINR(prop.pricePaise)}
                      </span>
                    </div>
                  </div>
                </Card>

                <ContactPanel
                  contactState={prop.contactState}
                  ownerName={prop.ownerName}
                  ownerRole="Property Lister"
                  onReveal={() => revealProperty(prop.id)}
                />
              </div>
            ))}
          </div>

          {/* Placement 3: Compact Home Loan Advertisement (Near Properties Section) */}
          <HomepageHomeLoanAd campaign={HOMEPAGE_PROPERTY_FINANCE_ADS.find((b) => b.active)} />
        </div>

        {/* Featured Materials Suite */}
        <div>
          <h3 className="font-heading text-xl font-bold text-slate-900 mb-6">
            Featured Building Materials
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {materials.map((item) => (
              <Card
                key={item.id}
                interactive
                className="p-0 overflow-hidden flex flex-col h-full bg-white border border-slate-200"
              >
                {item.imageUrl && (
                  <div className="relative h-44 w-full bg-slate-100 overflow-hidden">
                    <img
                      src={item.imageUrl}
                      alt={item.name}
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute top-3 left-3 flex gap-2">
                      <Badge
                        variant="neutral"
                        className="bg-slate-900/80 backdrop-blur-sm text-white font-bold text-[10px]"
                      >
                        Material
                      </Badge>
                      {item.isSale && (
                        <Badge
                          variant="secondary"
                          className="bg-amber-500 text-brand-ink font-black text-[10px]"
                        >
                          SALE
                        </Badge>
                      )}
                    </div>
                  </div>
                )}
                <div className="p-5 flex flex-col flex-1 justify-between space-y-4">
                  <div>
                    <h4 className="font-heading font-bold text-lg text-slate-900">{item.name}</h4>
                    <p className="text-xs text-slate-500 mt-1">{item.specification}</p>
                  </div>
                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                    <div>
                      <span className="text-xl font-bold font-heading text-slate-900">
                        {formatINR(item.pricePaise)}
                      </span>
                      <span className="text-xs text-slate-500 font-normal"> /{item.unit}</span>
                    </div>
                    <Button
                      variant="primary"
                      size="sm"
                      className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
                    >
                      Add to Cart
                    </Button>
                  </div>
                </div>
              </Card>
            ))}

            {/* Placement 2: Sponsored Discovery Card (Inserted inside Featured Discovery Grid) */}
            {(() => {
              const activeSpCard = HOMEPAGE_SPONSORED_DISCOVERY.find((c) => c.active);
              if (!activeSpCard) return null;
              return (
                <Card
                  data-testid="sponsored-discovery-card"
                  interactive
                  className="p-0 overflow-hidden flex flex-col h-full bg-white border border-amber-300/80 shadow-sm"
                >
                  <div className="relative h-44 w-full bg-slate-100 overflow-hidden">
                    <img
                      src={activeSpCard.image || '/ultratech_cement_bags.jpg'}
                      alt={activeSpCard.headline}
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute top-3 left-3 flex gap-2">
                      <Badge
                        variant="secondary"
                        className="bg-amber-400 text-brand-ink font-black text-[10px] uppercase"
                      >
                        ⚡ {activeSpCard.disclosureLabel}
                      </Badge>
                    </div>
                  </div>
                  <div className="p-5 flex flex-col flex-1 justify-between space-y-4 text-left">
                    <div>
                      <span className="text-[10px] font-bold text-amber-900 bg-amber-100 px-2 py-0.5 rounded uppercase tracking-wider block w-fit mb-1">
                        By {activeSpCard.advertiserName}
                      </span>
                      <h4 className="font-heading font-bold text-lg text-slate-900">
                        {activeSpCard.headline}
                      </h4>
                      <p className="text-xs text-slate-500 mt-1 line-clamp-2">
                        {activeSpCard.supportingText}
                      </p>
                    </div>
                    <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                      <a href={activeSpCard.destination} className="w-full">
                        <Button
                          variant="primary"
                          size="sm"
                          className="w-full text-xs font-bold py-2 justify-center"
                        >
                          {activeSpCard.ctaLabel || 'Learn More'} →
                        </Button>
                      </a>
                    </div>
                  </div>
                </Card>
              );
            })()}
          </div>
        </div>

        {/* Featured Local Services Suite */}
        <div>
          <h3 className="font-heading text-xl font-bold text-slate-900 mb-6">
            Verified Local Trade Professionals
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {servicesState.map((srv) => {
              const avgRating =
                srv.ratingCount > 0 ? (srv.ratingSum / srv.ratingCount).toFixed(1) : null;
              return (
                <div key={srv.id} className="flex flex-col gap-4">
                  <Card className="p-0 overflow-hidden flex flex-col bg-white border border-slate-200">
                    {srv.imageUrl && (
                      <div className="relative h-52 w-full bg-slate-100 overflow-hidden">
                        <img
                          src={srv.imageUrl}
                          alt={srv.name}
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute top-3 left-3">
                          <Badge
                            variant="secondary"
                            className="bg-emerald-700 text-white font-bold text-[10px]"
                          >
                            Verified Professional
                          </Badge>
                        </div>
                        <div className="absolute top-3 right-3 bg-white/90 backdrop-blur-sm text-slate-900 px-2.5 py-1 rounded-full text-xs font-bold shadow-sm">
                          📍 {srv.locality}, {srv.city}
                        </div>
                      </div>
                    )}
                    <div className="p-5 flex flex-col space-y-2">
                      <h4 className="font-heading font-bold text-lg text-slate-900">{srv.name}</h4>
                      <p className="text-xs text-slate-500 font-medium">{srv.category}</p>
                      <div className="flex items-center gap-3 text-xs text-slate-600 pt-2 border-t border-slate-100">
                        <span className="font-extrabold text-amber-600">
                          {avgRating === null
                            ? 'Not yet rated'
                            : `⭐ ${avgRating} (${srv.ratingCount} reviews)`}
                        </span>
                        <span>•</span>
                        <span className="font-medium">{srv.experienceYears} Years Exp.</span>
                      </div>
                    </div>
                  </Card>

                  <ContactPanel
                    contactState={srv.contactState}
                    ownerName={srv.ownerName}
                    ownerRole="Service Provider"
                    onReveal={() => revealService(srv.id)}
                  />
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
