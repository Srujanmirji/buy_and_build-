import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router';
import { ContactPanel } from '@buybuild/ui/ContactPanel';
import { formatINR } from '../../lib/formatters';
import { getPropertyDetail, PROPERTY_DETAILS } from './detail-fixtures';
import { fetchPublicListing } from './listings.search';
import { PublicListingDetail } from './components/PublicListingDetail';
import type { PublicListing } from '@buybuild/contracts/types';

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

function HeartIcon({ className = 'h-5 w-5' }: IconProps) {
  return (
    <svg aria-hidden="true" className={className} fill="none" viewBox="0 0 24 24">
      <path
        d="M20.8 4.8a5.5 5.5 0 0 0-7.8 0L12 5.9l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.4a5.5 5.5 0 0 0 0-7.8Z"
        fill="currentColor"
        stroke="currentColor"
        strokeLinejoin="round"
        strokeWidth="1.5"
      />
    </svg>
  );
}

function formatCrore(pricePaise: number) {
  const crorePaise = 1000000000;
  const value = pricePaise / crorePaise;
  return `₹${Number.isInteger(value) ? value.toFixed(0) : value.toFixed(2).replace(/0$/, '')} Cr`;
}

export function PropertyDetailPage() {
  const { propertySlug } = useParams();
  const navigate = useNavigate();
  const property = getPropertyDetail(propertySlug);

  /**
   * Two sources, deliberately.
   *
   * The fixtures are the two demo properties the page was built around. Every
   * listing an agent actually posts arrives by code instead, and used to match
   * no fixture and redirect away — so every card on the marketplace was a dead
   * link. Anything that is not a demo slug is looked up in the database.
   */
  const [liveListing, setLiveListing] = useState<PublicListing | null>(null);
  const [isLookingUp, setIsLookingUp] = useState(!property);

  useEffect(() => {
    if (property || !propertySlug) return;

    let isCurrent = true;
    setIsLookingUp(true);
    fetchPublicListing(propertySlug)
      .then((found) => {
        if (isCurrent) setLiveListing(found);
      })
      .catch(() => {
        if (isCurrent) setLiveListing(null);
      })
      .finally(() => {
        if (isCurrent) setIsLookingUp(false);
      });

    return () => {
      isCurrent = false;
    };
  }, [property, propertySlug]);
  const [activeImage, setActiveImage] = useState(0);
  const [isWishlisted, setIsWishlisted] = useState(false);
  const [siteVisitRequested, setSiteVisitRequested] = useState(false);

  useEffect(() => {
    if (property) {
      document.title = `${property.title} — Buy N Build`;
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
    }
  }, [property]);

  if (!property) {
    if (isLookingUp) {
      return (
        <div role="status" className="bg-surface min-h-screen py-24 text-center text-sm font-bold text-on-surface-variant">
          Loading listing…
        </div>
      );
    }
    if (liveListing) return <PublicListingDetail listing={liveListing} />;
    return <Navigate to="/properties" replace />;
  }

  const relatedProperties = PROPERTY_DETAILS.filter((item) => item.slug !== property.slug);
  const signInForContact = () => {
    navigate(`/auth?redirect=${encodeURIComponent(`/properties/${property.slug}`)}`);
  };

  return (
    <div className="min-h-screen bg-surface pb-20 md:pb-0" data-testid="property-detail-page">
      <div className="mx-auto min-w-0 max-w-7xl px-4 py-5 sm:px-6 lg:px-8 lg:py-8">
        <nav aria-label="Breadcrumb" className="mb-5 flex flex-wrap items-center gap-2 text-xs font-semibold text-on-surface-variant">
          <Link className="transition-colors hover:text-primary" to="/properties">
            Properties
          </Link>
          <span aria-hidden="true">/</span>
          <Link className="transition-colors hover:text-primary" to={`/properties?city=${property.city}`}>
            {property.city}
          </Link>
          <span aria-hidden="true">/</span>
          <span className="text-on-surface">{property.builder}</span>
        </nav>

        <section className="grid min-w-0 items-start gap-7 lg:grid-cols-[minmax(0,1.35fr)_minmax(340px,0.85fr)]">
          <div className="min-w-0">
            <div className="relative aspect-[4/3] overflow-hidden rounded-2xl border border-outline-variant bg-surface-container-low shadow-card sm:aspect-[16/10]">
              <img
                src={property.galleryImages[activeImage]}
                alt={`${property.title} view ${activeImage + 1}`}
                className="h-full w-full object-cover"
              />
              <div className="absolute left-4 top-4 flex flex-col items-start gap-2">
                <span className="rounded-full bg-primary-fixed px-3 py-1.5 text-[10px] font-black uppercase tracking-[0.12em] text-brand-ink shadow-sm">
                  Featured Project
                </span>
                <span className="rounded-full bg-brand-green px-3 py-1.5 text-[10px] font-black uppercase tracking-[0.12em] text-white shadow-sm">
                  Verified Listing
                </span>
              </div>
              <button
                type="button"
                aria-label={isWishlisted ? 'Remove from shortlist' : 'Add to shortlist'}
                aria-pressed={isWishlisted}
                onClick={() => setIsWishlisted((current) => !current)}
                className={`absolute right-4 top-4 inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/70 bg-white/95 shadow-sm transition-colors ${
                  isWishlisted ? 'text-primary' : 'text-on-surface-variant hover:text-primary'
                }`}
              >
                <HeartIcon />
              </button>
              <span className="absolute bottom-4 right-4 rounded-full bg-brand-ink/90 px-3 py-1.5 text-xs font-bold text-white">
                {activeImage + 1} / {property.galleryImages.length}
              </span>
            </div>

            <div className="mt-3 grid grid-cols-4 gap-2 sm:gap-3">
              {property.galleryImages.map((image, index) => (
                <button
                  key={image}
                  type="button"
                  aria-label={`Show property image ${index + 1}`}
                  aria-pressed={activeImage === index}
                  onClick={() => setActiveImage(index)}
                  className={`aspect-[4/3] overflow-hidden rounded-xl border-2 transition-all ${
                    activeImage === index
                      ? 'border-primary shadow-sm'
                      : 'border-transparent opacity-75 hover:opacity-100'
                  }`}
                >
                  <img src={image} alt="" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          </div>

          <div className="min-w-0 lg:sticky lg:top-24">
            <p className="text-sm font-bold text-primary">{property.builder}</p>
            <h1 className="mt-2 break-words font-heading text-3xl font-extrabold leading-tight tracking-[-0.035em] text-brand-ink sm:text-4xl">
              {property.title}
            </h1>
            <p className="mt-3 text-sm font-semibold text-on-surface-variant">
              📍 {property.locality}, {property.city}
            </p>

            <div className="mt-6 overflow-hidden rounded-2xl border border-outline-variant bg-surface-container-lowest shadow-card">
              <div className="border-b border-outline-variant p-5 sm:p-6">
                <p className="font-heading text-3xl font-black text-brand-ink">
                  {formatCrore(property.startingPricePaise)}
                  <span className="ml-2 text-sm font-semibold text-on-surface-variant">onwards</span>
                </p>
                <p className="mt-1 text-xs font-semibold text-on-surface-variant">
                  {formatINR(property.pricePerSqftPaise)} / sq.ft
                </p>
              </div>

              <dl className="grid grid-cols-2 divide-x divide-y divide-outline-variant">
                {[
                  ['Verification', 'Documents Reviewed'],
                  ['Listing', 'Verified Project'],
                  ['Unit size', property.areaRange],
                  ['Configuration', property.configuration],
                  ['Status', property.status],
                  ['Possession', property.possession],
                ].map(([label, value]) => (
                  <div key={label} className="min-h-[82px] p-4">
                    <dt className="text-[10px] font-black uppercase tracking-[0.1em] text-on-surface-variant">
                      {label}
                    </dt>
                    <dd className="mt-1 text-sm font-extrabold text-on-surface">{value}</dd>
                  </div>
                ))}
              </dl>

              <div className="space-y-3 p-5">
                <button
                  type="button"
                  onClick={signInForContact}
                  className="inline-flex min-h-[48px] w-full items-center justify-center rounded-xl bg-brand-ink px-5 text-sm font-extrabold text-white shadow-sm transition-colors hover:bg-brand-green"
                >
                  Contact Builder
                </button>
                <button
                  type="button"
                  onClick={() => setSiteVisitRequested(true)}
                  className="inline-flex min-h-[48px] w-full items-center justify-center rounded-xl border border-outline bg-transparent px-5 text-sm font-extrabold text-brand-ink transition-colors hover:border-primary hover:bg-primary-fixed/60"
                >
                  {siteVisitRequested ? 'Site Visit Requested ✓' : 'Schedule Site Visit'}
                </button>
              </div>
            </div>
          </div>
        </section>

        <section className="mt-12" aria-labelledby="property-overview-heading">
          <h2 id="property-overview-heading" className="font-heading text-2xl font-extrabold text-brand-ink">
            Overview
          </h2>
          <p className="mt-3 max-w-4xl text-sm font-medium leading-7 text-on-surface-variant">
            {property.overview}
          </p>
        </section>

        <section className="mt-10" aria-labelledby="configuration-heading">
          <h2 id="configuration-heading" className="font-heading text-2xl font-extrabold text-brand-ink">
            Configuration &amp; Pricing
          </h2>
          <div className="mt-4 overflow-x-auto rounded-2xl border border-outline-variant bg-surface-container-lowest">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="bg-surface-container-low text-[10px] uppercase tracking-[0.08em] text-on-surface-variant">
                <tr>
                  <th className="px-5 py-4 font-black">Configuration</th>
                  <th className="px-5 py-4 font-black">Size range</th>
                  <th className="px-5 py-4 font-black">Starting price</th>
                  <th className="px-5 py-4 font-black">Price / sq.ft</th>
                  <th className="px-5 py-4 font-black">Availability</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant">
                {property.configurations.map((configuration) => (
                  <tr key={configuration.name}>
                    <td className="px-5 py-4 font-extrabold text-on-surface">{configuration.name}</td>
                    <td className="px-5 py-4 font-semibold text-on-surface-variant">{configuration.area}</td>
                    <td className="px-5 py-4 font-extrabold text-on-surface">
                      {formatCrore(configuration.startingPricePaise)} onwards
                    </td>
                    <td className="px-5 py-4 font-semibold text-on-surface-variant">
                      {formatINR(configuration.pricePerSqftPaise)}
                    </td>
                    <td className="px-5 py-4 font-extrabold text-brand-green">{configuration.availability}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-[11px] font-medium text-on-surface-variant">
            Prices are indicative and may change based on floor, facing and availability.
          </p>
        </section>

        <section className="mt-10" aria-labelledby="amenities-heading">
          <h2 id="amenities-heading" className="font-heading text-2xl font-extrabold text-brand-ink">
            Amenities
          </h2>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
            {property.amenities.map((amenity) => (
              <div
                key={amenity}
                className="flex min-h-[104px] flex-col items-center justify-center rounded-xl border border-outline-variant bg-surface-container-lowest p-3 text-center"
              >
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-secondary-fixed text-brand-green">
                  <CheckIcon />
                </span>
                <span className="mt-2 text-xs font-bold text-on-surface">{amenity}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="mt-10 grid gap-5 lg:grid-cols-2">
          <div className="rounded-2xl border border-outline-variant bg-surface-container-lowest p-5 sm:p-6">
            <h2 className="font-heading text-xl font-extrabold text-brand-ink">Project Highlights</h2>
            <ul className="mt-4 space-y-3">
              {property.highlights.map((highlight) => (
                <li key={highlight} className="flex gap-3 text-sm font-medium text-on-surface-variant">
                  <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-brand-green text-brand-green">
                    <CheckIcon className="h-3 w-3" />
                  </span>
                  {highlight}
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-2xl border border-outline-variant bg-surface-container-lowest p-5 sm:p-6">
            <h2 className="font-heading text-xl font-extrabold text-brand-ink">Location &amp; Connectivity</h2>
            <dl className="mt-4 divide-y divide-outline-variant">
              {property.nearby.map((place) => (
                <div key={place.name} className="flex items-center justify-between gap-4 py-2.5 text-sm">
                  <dt className="font-semibold text-on-surface-variant">{place.name}</dt>
                  <dd className="shrink-0 font-extrabold text-on-surface">{place.distance}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section className="mt-10 grid overflow-hidden rounded-2xl border border-outline-variant bg-surface-container-lowest lg:grid-cols-[1fr_1fr_1.15fr]">
          <div className="p-5 sm:p-6">
            <h2 className="font-heading text-xl font-extrabold text-brand-ink">Project Information</h2>
            <dl className="mt-4 space-y-2 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-on-surface-variant">Project status</dt>
                <dd className="font-extrabold text-on-surface">{property.status}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-on-surface-variant">Possession</dt>
                <dd className="font-extrabold text-on-surface">{property.possession}</dd>
              </div>
            </dl>
          </div>
          <div className="border-y border-outline-variant p-5 sm:p-6 lg:border-x lg:border-y-0">
            <p className="text-xs font-black uppercase tracking-[0.12em] text-primary">Builder</p>
            <h2 className="mt-2 font-heading text-2xl font-black text-brand-ink">{property.builder}</h2>
            <p className="mt-3 text-sm font-medium leading-6 text-on-surface-variant">
              Verified project information, construction milestones and ownership documents are reviewed before publication.
            </p>
          </div>
          <div className="bg-surface-container-low p-5 sm:p-6">
            <h2 className="font-heading text-xl font-extrabold text-brand-ink">Interested in this property?</h2>
            <p className="mt-2 text-sm font-medium text-on-surface-variant">
              Sign in to request pricing, unit availability and a site visit without exposing contact details publicly.
            </p>
            <div className="mt-4">
              <ContactPanel
                contactState={property.contactState}
                ownerName={property.builder}
                ownerRole="Verified Builder"
                onReveal={signInForContact}
              />
            </div>
          </div>
        </section>

        {relatedProperties.length > 0 && (
          <section className="mt-12" aria-labelledby="similar-properties-heading">
            <div className="flex items-end justify-between gap-4">
              <h2 id="similar-properties-heading" className="font-heading text-2xl font-extrabold text-brand-ink">
                Similar Properties
              </h2>
              <Link className="text-sm font-extrabold text-primary hover:underline" to="/properties">
                View all
              </Link>
            </div>
            <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {relatedProperties.map((item) => (
                <Link
                  key={item.slug}
                  to={`/properties/${item.slug}`}
                  className="group overflow-hidden rounded-2xl border border-outline-variant bg-surface-container-lowest shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-card"
                >
                  <img src={item.imageUrl} alt={item.title} className="aspect-[16/9] w-full object-cover" />
                  <div className="p-4">
                    <p className="text-xs font-semibold text-on-surface-variant">
                      {item.locality}, {item.city}
                    </p>
                    <h3 className="mt-1 font-heading text-lg font-extrabold text-brand-ink group-hover:text-primary">
                      {item.title}
                    </h3>
                    <p className="mt-3 font-heading text-xl font-black text-brand-ink">
                      {formatCrore(item.startingPricePaise)} onwards
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
