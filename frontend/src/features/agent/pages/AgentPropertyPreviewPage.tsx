import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router';
import { Badge } from '@buybuild/ui/Badge';
import { Button } from '@buybuild/ui/Button';
import { Card } from '@buybuild/ui/Card';
import { formatINR } from '../../../lib/formatters';
import { AgentPropertyService } from '../agentPropertyService';
import { AgentService } from '../agentService';
import type { AgentPropertyListing } from '../types';

export function AgentPropertyPreviewPage() {
  const params = useParams();
  const navigate = useNavigate();
  const listingId = params.listingId || '';

  const [listing, setListing] = useState<AgentPropertyListing | null>(null);
  const application = AgentService.loadApplication();
  const agentName = application.account.fullLegalName || 'Real Estate Agent';
  const reraNum = application.reraAgency?.reraRegistrationNumber || 'Verified Agent';

  useEffect(() => {
    document.title = 'Property Listing Preview — Buy N Build';
    window.scrollTo(0, 0);
    if (listingId) {
      const found = AgentPropertyService.getPropertyById(listingId);
      if (found) setListing(found);
    }
  }, [listingId]);

  if (!listing) return null;

  const priceFormatted =
    listing.purpose === 'sale'
      ? listing.pricing.salePricePaise
        ? formatINR(listing.pricing.salePricePaise)
        : 'Price on Request'
      : listing.pricing.monthlyRentPaise
        ? `${formatINR(listing.pricing.monthlyRentPaise)}/mo`
        : 'Rent on Request';

  const mainPhoto =
    listing.media.photos.find((p) => p.isCover)?.url ||
    listing.media.photos[0]?.url ||
    'https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?auto=format&fit=crop&w=1200&q=80';

  return (
    <div className="min-h-screen bg-slate-50 pb-20" data-testid="agent-property-preview">
      {/* Top Preview Mode Banner */}
      <div className="bg-amber-500 text-slate-950 px-4 py-3 sticky top-0 z-50 shadow-md">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-4 text-xs font-black">
          <div className="flex items-center gap-2">
            <span className="text-base">👁️</span>
            <span>
              PREVIEW MODE — This is a preview of your listing as seen by property buyers.
            </span>
          </div>

          <div className="flex items-center gap-3">
            <Button
              size="sm"
              variant="outline"
              onClick={() => navigate(`/agent/listings/${listing.id}/edit`)}
              className="bg-white text-slate-950 font-black text-xs px-4 py-1.5 rounded-lg border-none"
            >
              ← Return to Editing
            </Button>
            <Button
              size="sm"
              variant="primary"
              onClick={() => navigate('/agent/listings')}
              className="bg-slate-900 text-white font-bold text-xs px-4 py-1.5 rounded-lg"
            >
              Close Preview
            </Button>
          </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        {/* Main Photo Gallery */}
        <div className="rounded-3xl overflow-hidden border border-slate-200 shadow-md bg-slate-950 relative">
          <img
            src={mainPhoto}
            alt={listing.basicDetails.title}
            className="w-full h-[400px] object-cover"
          />
          <div className="absolute bottom-4 left-4 bg-slate-900/80 backdrop-blur-xs text-white text-xs font-bold px-3 py-1.5 rounded-xl border border-white/20">
            📷 {listing.media.photos.length || 1} Property Photos
          </div>
        </div>

        {/* Title, Locality & Pricing Row */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-8 space-y-6">
            <div className="bg-white p-6 rounded-3xl border border-slate-200 space-y-3 shadow-xs">
              <div className="flex items-center gap-2">
                <Badge
                  variant="primary"
                  className="bg-amber-500 text-slate-950 font-black uppercase"
                >
                  FOR {listing.purpose.toUpperCase()}
                </Badge>
                <Badge
                  variant="neutral"
                  className="bg-slate-100 text-slate-800 font-bold uppercase"
                >
                  {listing.specifications.propertyType.replace(/_/g, ' ')}
                </Badge>
              </div>

              <h1 className="font-heading font-black text-2xl sm:text-3xl text-slate-900">
                {listing.basicDetails.title || 'Untitled Property'}
              </h1>

              <p className="text-sm font-bold text-slate-600 flex items-center gap-1.5">
                <span>📍</span>
                <span>
                  {listing.location.localityPublic}, {listing.location.city},{' '}
                  {listing.location.state}
                </span>
              </p>

              <div className="pt-2 text-2xl font-black text-emerald-700">{priceFormatted}</div>
            </div>

            {/* Property Key Specs */}
            <div className="bg-white p-6 rounded-3xl border border-slate-200 space-y-4 shadow-xs">
              <h3 className="font-heading font-bold text-base text-slate-900">Property Overview</h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs font-medium">
                <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
                  <span className="text-slate-400 block text-[10px] uppercase">BEDROOMS</span>
                  <strong className="text-slate-900 text-sm font-bold">
                    {listing.specifications.bedrooms || 'N/A'} BHK
                  </strong>
                </div>
                <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
                  <span className="text-slate-400 block text-[10px] uppercase">BATHROOMS</span>
                  <strong className="text-slate-900 text-sm font-bold">
                    {listing.specifications.bathrooms || 'N/A'} Baths
                  </strong>
                </div>
                <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
                  <span className="text-slate-400 block text-[10px] uppercase">BUILT-UP AREA</span>
                  <strong className="text-slate-900 text-sm font-bold">
                    {listing.specifications.builtUpAreaSqft || 'N/A'} Sq.Ft
                  </strong>
                </div>
                <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
                  <span className="text-slate-400 block text-[10px] uppercase">FURNISHING</span>
                  <strong className="text-slate-900 text-sm font-bold capitalize">
                    {listing.specifications.furnishing.replace('_', ' ')}
                  </strong>
                </div>
              </div>
            </div>

            {/* Description */}
            <div className="bg-white p-6 rounded-3xl border border-slate-200 space-y-3 shadow-xs">
              <h3 className="font-heading font-bold text-base text-slate-900">Description</h3>
              <p className="text-xs text-slate-700 font-medium leading-relaxed whitespace-pre-line">
                {listing.basicDetails.description || 'No description provided.'}
              </p>
            </div>

            {/* Amenities */}
            <div className="bg-white p-6 rounded-3xl border border-slate-200 space-y-3 shadow-xs">
              <h3 className="font-heading font-bold text-base text-slate-900">
                Amenities &amp; Features
              </h3>
              <div className="flex flex-wrap gap-2">
                {listing.amenities.map((amenity) => (
                  <span
                    key={amenity}
                    className="px-3 py-1.5 rounded-xl bg-slate-100 text-slate-800 text-xs font-bold border border-slate-200"
                  >
                    ✓ {amenity}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Right Contact Panel Preview */}
          <div className="lg:col-span-4 space-y-6">
            <Card className="p-6 bg-white border border-slate-200 rounded-3xl space-y-5 shadow-md">
              <div className="space-y-2 border-b border-slate-100 pb-4">
                <span className="text-[10px] font-black uppercase text-amber-900 tracking-wider block">
                  LISTED BY VERIFIED AGENT
                </span>
                <h4 className="font-heading font-black text-lg text-slate-900">{agentName}</h4>
                <Badge
                  variant="primary"
                  className="bg-emerald-700 text-white text-[10px] font-bold"
                >
                  ✓ VERIFIED RERA AGENT ({reraNum})
                </Badge>
              </div>

              {/* Allowed Contact Actions */}
              <div className="space-y-3 pt-2">
                <Button
                  variant="primary"
                  className="w-full bg-amber-500 text-slate-950 font-black py-3 rounded-xl text-xs cursor-pointer shadow-sm"
                >
                  📞 Reveal Phone Number
                </Button>
                <Button
                  variant="outline"
                  className="w-full text-slate-900 font-bold py-3 rounded-xl text-xs"
                >
                  ✉️ Send Email Enquiry
                </Button>
                <Button
                  variant="outline"
                  className="w-full text-emerald-800 border-emerald-300 bg-emerald-50 font-bold py-3 rounded-xl text-xs"
                >
                  💬 WhatsApp Inquirer
                </Button>
              </div>

              <p className="text-[11px] text-slate-500 font-medium text-center pt-2">
                Buy N Build properties operate via direct contact inquiry only.
              </p>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
