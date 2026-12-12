import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router';
import { Badge } from '@buybuild/ui/Badge';
import { Button } from '@buybuild/ui/Button';
import { formatINR } from '@buybuild/utils/formatters';
import { AgentWorkspaceShell } from '../components/layout/AgentWorkspaceShell';
import { createDraft, deleteDraft, getDraft, saveDraft } from '../agent-drafts.store';
import { submitListing } from '../../../shared/api/listings.api';
import { needsRera, toSubmitRequest } from '../listing-submission';
import type { AgentPropertyListing, PropertyTypeOption } from '../types';
import { PrivacyBadge } from '../components/common/PrivacyBadge';
import { DocumentUploadCard } from '../components/common/DocumentUploadCard';
import { ReferralCodeInput } from '../../../shared/components/ReferralCodeInput';
import { DEMO_AGENT_CODE } from '../referral.fixtures';
import { MarketplaceIcon } from '../../../shared/components/MarketplaceIcon';
import { LocationPin } from '../../../shared/components/LocationPin';
import { FurnishingItemsPicker } from '../../../shared/components/FurnishingItemsPicker';
import { photoAt } from '../../../shared/lib/photo-size';

const STEPS = [
  { id: 1, name: 'Purpose & Type' },
  { id: 2, name: 'Basic Details' },
  { id: 3, name: 'Location' },
  { id: 4, name: 'Specifications' },
  { id: 5, name: 'Amenities' },
  { id: 6, name: 'Price & Rent' },
  { id: 7, name: 'Photos & Media' },
  { id: 8, name: 'Authorization' },
  { id: 9, name: 'Contact' },
  { id: 10, name: 'Review & Submit' },
];

const AMENITY_OPTIONS = [
  'Lift',
  'Power Backup',
  'Security',
  'CCTV',
  'Parking',
  'Gym',
  'Swimming Pool',
  'Clubhouse',
  'Garden',
  'Children Play Area',
  'Water Supply',
  'Public Transport Access',
];

/** A typed whole number, or unset when the box is empty — never a silent 0. */
function wholeNumberOrUnset(raw: string): number | undefined {
  const value = Number.parseInt(raw, 10);
  return Number.isFinite(value) && value >= 0 ? value : undefined;
}

/** Rupees as typed, stored as integer paise; empty stays unset. */
function paiseOrUnset(raw: string): number | undefined {
  const rupees = Number.parseFloat(raw);
  return Number.isFinite(rupees) && rupees >= 0 ? Math.round(rupees * 100) : undefined;
}

function rupeesOrBlank(paise: number | undefined): string {
  return paise === undefined ? '' : String(Math.round(paise / 100));
}

export function AgentPropertyFormPage() {
  const params = useParams();
  const navigate = useNavigate();
  const listingId = params.listingId;

  const [currentStep, setCurrentStep] = useState(1);
  const [listing, setListing] = useState<AgentPropertyListing | null>(null);
  const createdDraft = useRef<AgentPropertyListing | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [saveStatus, setSaveStatus] = useState<string>('Draft Saved');
  const [error, setError] = useState<string | null>(null);

  // Form input states
  // Blank until typed: a sample price shown here was never saved, so the
  // agent saw ₹1.65 Cr and the server received no price at all.
  const [salePriceRupees, setSalePriceRupees] = useState<string>('');
  const [rentRupees, setRentRupees] = useState<string>('');

  useEffect(() => {
    document.title = listingId
      ? 'Edit Property Listing — Agent Workspace'
      : 'Add New Property — Agent Workspace';

    if (listingId) {
      const existing = getDraft(listingId);
      if (existing) {
        setListing(existing);
        if (existing.pricing.salePricePaise) {
          setSalePriceRupees(String(Math.round(existing.pricing.salePricePaise / 100)));
        }
        if (existing.pricing.monthlyRentPaise) {
          setRentRupees(String(Math.round(existing.pricing.monthlyRentPaise / 100)));
        }
        return;
      }
      // An edit link to a draft this browser no longer has. Making a fresh one
      // here would leave the URL pointing at nothing.
      navigate('/agent/listings', { replace: true });
      return;
    }

    // Once per visit: StrictMode runs effects twice in development, and each
    // run would otherwise leave another empty draft behind.
    if (!createdDraft.current) createdDraft.current = createDraft('sale');
    setListing(createdDraft.current);
  }, [listingId, navigate]);

  if (!listing) return null;

  const handleAutoSave = async (updated: AgentPropertyListing) => {
    setListing(updated);
    setIsSaving(true);
    setSaveStatus('Saving draft...');
    try {
      saveDraft(updated);
      setIsSaving(false);
      setSaveStatus('Draft Saved');
    } catch {
      setIsSaving(false);
      setSaveStatus('Save Failed');
    }
  };

  const toggleAmenity = (amenity: string) => {
    const exists = listing.amenities.includes(amenity);
    const updatedAmenities = exists
      ? listing.amenities.filter((a) => a !== amenity)
      : [...listing.amenities, amenity];

    handleAutoSave({
      ...listing,
      amenities: updatedAmenities,
    });
  };

  /**
   * Publishes the listing.
   *
   * The draft lives in localStorage while it is being written — that is fine,
   * it is one person's unfinished work on one device. Submitting is different:
   * it puts the listing in front of buyers and can pay a referring agent, so it
   * goes to the server.
   *
   * What is sent, and what is deliberately left out, is decided in
   * toSubmitRequest. Floor plans, photos and contact preferences still have
   * nowhere to live on the server and stay in the draft.
   */
  const handleSubmitForReview = async () => {
    setError(null);
    if (needsRera(listing) && !listing.basicDetails.reraNumber?.trim()) {
      setError('Add the RERA registration number in step 4: every under-construction project for sale must have one.');
      return;
    }
    setIsSubmitting(true);
    try {
      const published = await submitListing(toSubmitRequest(listing));

      // The draft has served its purpose; leaving it behind would show the
      // agent a stale copy of something already live.
      deleteDraft(listing.id);
      setIsSubmitting(false);
      const waiting = published.status === 'pending_review' ? '&waiting=1' : '';
      navigate(`/agent/listings?published=${encodeURIComponent(published.listingCode)}${waiting}`);
    } catch (err: unknown) {
      setIsSubmitting(false);
      setError(err instanceof Error ? err.message : 'Could not publish your listing.');
    }
  };

  return (
    <AgentWorkspaceShell
      title={listingId ? `Edit Listing (${listing.listingCode})` : 'Create New Property Listing'}
      showAddPropertyButton={false}
    >
      <div className="space-y-6" data-testid="agent-property-form">
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Badge variant="primary" className="bg-amber-500 text-brand-ink font-black">
                STEP {currentStep} OF 10
              </Badge>
              <span className="text-xs font-bold text-slate-800">
                {STEPS[currentStep - 1]?.name}
              </span>
            </div>
            <span className="text-[11px] font-bold text-slate-500 flex items-center gap-1">
              <MarketplaceIcon name={isSaving ? 'clock' : 'save'} className="h-3.5 w-3.5" />{' '}
              {saveStatus}
            </span>
          </div>

          <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
            <div
              className="bg-amber-500 h-full transition-[width] duration-300 rounded-full"
              style={{ width: `${(currentStep / 10) * 100}%` }}
            />
          </div>
        </div>

        {error && (
          <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold rounded-xl">
            <MarketplaceIcon name="alert" className="inline h-3.5 w-3.5 align-text-bottom" />{' '}
            {error}
          </div>
        )}

        {currentStep === 1 && (
          <div className="bg-white p-6 rounded-2xl border border-slate-200 space-y-6">
            <h3 className="font-heading font-black text-lg text-slate-900">
              1. Listing Purpose &amp; Property Type
            </h3>

            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-800">
                Listing Purpose <span className="text-red-500">*</span>
              </label>
              <div className="flex gap-4">
                <label
                  className={`flex-1 p-4 rounded-xl border-2 cursor-pointer transition ${listing.purpose === 'sale' ? 'border-amber-500 bg-amber-50/50 font-black text-slate-950' : 'border-slate-200'}`}
                >
                  <input
                    type="radio"
                    name="purpose"
                    checked={listing.purpose === 'sale'}
                    onChange={() => handleAutoSave({ ...listing, purpose: 'sale' })}
                    className="mr-2 accent-amber-500"
                  />
                  <MarketplaceIcon name="tag" className="inline h-3.5 w-3.5 align-text-bottom" />{' '}
                  For Sale
                </label>
                <label
                  className={`flex-1 p-4 rounded-xl border-2 cursor-pointer transition ${listing.purpose === 'rent' ? 'border-amber-500 bg-amber-50/50 font-black text-slate-950' : 'border-slate-200'}`}
                >
                  <input
                    type="radio"
                    name="purpose"
                    checked={listing.purpose === 'rent'}
                    onChange={() => handleAutoSave({ ...listing, purpose: 'rent' })}
                    className="mr-2 accent-amber-500"
                  />
                  <MarketplaceIcon name="key" className="inline h-3.5 w-3.5 align-text-bottom" />{' '}
                  For Rent
                </label>
              </div>
            </div>

            <div className="space-y-2 pt-2">
              <label htmlFor="prop-type-select" className="block text-xs font-bold text-slate-800">
                Property Category <span className="text-red-500">*</span>
              </label>
              <select
                id="prop-type-select"
                value={listing.specifications.propertyType}
                onChange={(e) =>
                  handleAutoSave({
                    ...listing,
                    specifications: {
                      ...listing.specifications,
                      propertyType: e.target.value as PropertyTypeOption,
                    },
                  })
                }
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white font-bold text-slate-800"
              >
                <option value="apartment">Residential Apartment / Flat</option>
                <option value="villa">Independent Villa / House</option>
                <option value="plot">Residential Plot / Land</option>
                <option value="commercial_office">Commercial Office Space</option>
                <option value="commercial_shop">Commercial Shop / Retail</option>
                <option value="warehouse">Godown / Warehouse</option>
                <option value="industrial">Industrial Plot / Factory</option>
                <option value="agricultural">Agricultural / Farm Land</option>
              </select>
            </div>
          </div>
        )}

        {currentStep === 2 && (
          <div className="bg-white p-6 rounded-2xl border border-slate-200 space-y-6">
            <h3 className="font-heading font-black text-lg text-slate-900">
              2. Basic Property Details
            </h3>

            <div className="space-y-1.5">
              <label htmlFor="prop-title" className="block text-xs font-bold text-slate-800">
                Property Title <span className="text-red-500">*</span>
              </label>
              <input
                id="prop-title"
                type="text"
                required
                maxLength={100}
                value={listing.basicDetails.title}
                onChange={(e) =>
                  handleAutoSave({
                    ...listing,
                    basicDetails: { ...listing.basicDetails, title: e.target.value },
                  })
                }
                placeholder="e.g. Luxury 3 BHK Apartment with Park View in Banjara Hills"
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 font-medium"
              />
              <span className="text-[10px] text-slate-400 block text-right">
                {listing.basicDetails.title.length} / 100 chars
              </span>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="prop-desc" className="block text-xs font-bold text-slate-800">
                Property Description <span className="text-red-500">*</span>
              </label>
              <textarea
                id="prop-desc"
                required
                rows={4}
                maxLength={2000}
                value={listing.basicDetails.description}
                onChange={(e) =>
                  handleAutoSave({
                    ...listing,
                    basicDetails: { ...listing.basicDetails, description: e.target.value },
                  })
                }
                placeholder="Describe key features, ventilation, proximity to schools, hospitals, and highways..."
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 font-medium"
              />
            </div>
          </div>
        )}

        {currentStep === 3 && (
          <div className="bg-white p-6 rounded-2xl border border-slate-200 space-y-6">
            <div className="border-b border-slate-100 pb-3 flex items-center justify-between">
              <h3 className="font-heading font-black text-lg text-slate-900">
                3. Location &amp; Address
              </h3>
              <PrivacyBadge type="private" label="Private Address Protected" />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="exact-addr" className="block text-xs font-bold text-slate-800">
                  Exact Residential / Commercial Address <span className="text-red-500">*</span>
                </label>
                <span className="text-[10px] font-bold text-rose-700 bg-rose-50 px-2 py-0.5 rounded">
                  Private (Never Public)
                </span>
              </div>
              <textarea
                id="exact-addr"
                required
                rows={2}
                value={listing.location.exactAddressPrivate}
                onChange={(e) =>
                  handleAutoSave({
                    ...listing,
                    location: { ...listing.location, exactAddressPrivate: e.target.value },
                  })
                }
                placeholder="Flat/Door No., Floor, Building Name, Street"
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 font-medium"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label htmlFor="pub-locality" className="block text-xs font-bold text-slate-800">
                    Locality / Sector Name <span className="text-red-500">*</span>
                  </label>
                  <PrivacyBadge type="public" label="Publicly Shown" />
                </div>
                <input
                  id="pub-locality"
                  type="text"
                  required
                  value={listing.location.localityPublic}
                  onChange={(e) =>
                    handleAutoSave({
                      ...listing,
                      location: { ...listing.location, localityPublic: e.target.value },
                    })
                  }
                  placeholder="e.g. Banjara Hills, Gachibowli, HITEC City"
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 font-medium"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="loc-city" className="block text-xs font-bold text-slate-800">
                  City <span className="text-red-500">*</span>
                </label>
                <input
                  id="loc-city"
                  type="text"
                  required
                  value={listing.location.city}
                  onChange={(e) =>
                    handleAutoSave({
                      ...listing,
                      location: { ...listing.location, city: e.target.value },
                    })
                  }
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 font-medium"
                />
              </div>
            </div>

            <LocationPin
              near={[listing.location.localityPublic, listing.location.city].filter(Boolean).join(', ')}
              point={
                listing.location.latitude != null && listing.location.longitude != null
                  ? { latitude: listing.location.latitude, longitude: listing.location.longitude }
                  : null
              }
              onChange={(point) =>
                handleAutoSave({
                  ...listing,
                  location: { ...listing.location, latitude: point?.latitude, longitude: point?.longitude },
                })
              }
            />
          </div>
        )}

        {currentStep === 4 && (
          <div className="bg-white p-6 rounded-2xl border border-slate-200 space-y-6">
            <h3 className="font-heading font-black text-lg text-slate-900">
              4. Property Specifications
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="spec-beds" className="block text-xs font-bold text-slate-800">
                  Bedrooms (BHK) — 0 for a 1 RK
                </label>
                <input
                  id="spec-beds"
                  type="number"
                  min={0}
                  max={20}
                  value={listing.specifications.bedrooms ?? ''}
                  onChange={(e) =>
                    handleAutoSave({
                      ...listing,
                      specifications: {
                        ...listing.specifications,
                        bedrooms: wholeNumberOrUnset(e.target.value),
                      },
                    })
                  }
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm font-medium"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="spec-baths" className="block text-xs font-bold text-slate-800">
                  Bathrooms
                </label>
                <input
                  id="spec-baths"
                  type="number"
                  min={0}
                  max={20}
                  value={listing.specifications.bathrooms ?? ''}
                  onChange={(e) =>
                    handleAutoSave({
                      ...listing,
                      specifications: {
                        ...listing.specifications,
                        bathrooms: wholeNumberOrUnset(e.target.value),
                      },
                    })
                  }
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm font-medium"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="spec-area" className="block text-xs font-bold text-slate-800">
                  Built-Up Area (Sq.Ft)
                </label>
                <input
                  id="spec-area"
                  type="number"
                  min={0}
                  value={listing.specifications.builtUpAreaSqft ?? ''}
                  onChange={(e) =>
                    handleAutoSave({
                      ...listing,
                      specifications: {
                        ...listing.specifications,
                        builtUpAreaSqft: wholeNumberOrUnset(e.target.value),
                      },
                    })
                  }
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm font-medium"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="spec-furnishing" className="block text-xs font-bold text-slate-800">
                  Furnishing
                </label>
                <select
                  id="spec-furnishing"
                  value={listing.specifications.furnishing ?? ''}
                  onChange={(e) =>
                    handleAutoSave({
                      ...listing,
                      specifications: {
                        ...listing.specifications,
                        furnishing: (e.target.value ||
                          undefined) as AgentPropertyListing['specifications']['furnishing'],
                      },
                    })
                  }
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm font-medium"
                >
                  <option value="">Not specified</option>
                  <option value="unfurnished">Unfurnished</option>
                  <option value="semi_furnished">Semi-furnished</option>
                  <option value="fully_furnished">Fully furnished</option>
                </select>
              </div>

              {(listing.specifications.furnishing === 'semi_furnished' ||
                listing.specifications.furnishing === 'fully_furnished') && (
                <div className="sm:col-span-2">
                  <FurnishingItemsPicker
                    items={listing.specifications.furnishingItems ?? {}}
                    onChange={(furnishingItems) =>
                      handleAutoSave({
                        ...listing,
                        specifications: { ...listing.specifications, furnishingItems },
                      })
                    }
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <label htmlFor="spec-parking" className="block text-xs font-bold text-slate-800">
                  Parking
                </label>
                <select
                  id="spec-parking"
                  value={listing.specifications.parking ?? ''}
                  onChange={(e) =>
                    handleAutoSave({
                      ...listing,
                      specifications: {
                        ...listing.specifications,
                        parking: (e.target.value ||
                          undefined) as AgentPropertyListing['specifications']['parking'],
                      },
                    })
                  }
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm font-medium"
                >
                  <option value="">Not specified</option>
                  <option value="none">No parking</option>
                  <option value="two_wheeler">Bike only</option>
                  <option value="four_wheeler">Car</option>
                  <option value="both">Car and bike</option>
                </select>
              </div>

              {listing.purpose === 'sale' && (
                <div className="space-y-1.5">
                  <label
                    htmlFor="spec-possession"
                    className="block text-xs font-bold text-slate-800"
                  >
                    Possession
                  </label>
                  <select
                    id="spec-possession"
                    value={listing.basicDetails.constructionStatus ?? ''}
                    onChange={(e) =>
                      handleAutoSave({
                        ...listing,
                        basicDetails: {
                          ...listing.basicDetails,
                          constructionStatus: (e.target.value ||
                            undefined) as AgentPropertyListing['basicDetails']['constructionStatus'],
                        },
                      })
                    }
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm font-medium"
                  >
                    <option value="">Not specified</option>
                    <option value="ready">Ready to move</option>
                    <option value="under_construction">Under construction</option>
                  </select>
                </div>
              )}

              {needsRera(listing) && (
                <div className="space-y-1.5">
                  <label htmlFor="spec-rera" className="block text-xs font-bold text-slate-800">
                    RERA registration number
                  </label>
                  <input
                    id="spec-rera"
                    type="text"
                    required
                    maxLength={60}
                    autoComplete="off"
                    autoCapitalize="characters"
                    spellCheck={false}
                    aria-describedby="spec-rera-hint"
                    value={listing.basicDetails.reraNumber ?? ''}
                    onChange={(e) =>
                      handleAutoSave({
                        ...listing,
                        basicDetails: { ...listing.basicDetails, reraNumber: e.target.value },
                      })
                    }
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm font-medium"
                  />
                  <p id="spec-rera-hint" className="text-xs text-slate-600">
                    Required for an under-construction sale. It is on the project&apos;s RERA certificate.
                  </p>
                </div>
              )}
            </div>
          </div>
        )}

        {currentStep === 5 && (
          <div className="bg-white p-6 rounded-2xl border border-slate-200 space-y-6">
            <h3 className="font-heading font-black text-lg text-slate-900">
              5. Amenities &amp; Facilities
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {AMENITY_OPTIONS.map((amenity) => {
                const isSelected = listing.amenities.includes(amenity);
                return (
                  <button
                    key={amenity}
                    type="button"
                    onClick={() => toggleAmenity(amenity)}
                    aria-pressed={isSelected}
                    className={`p-3 rounded-xl border text-xs font-bold text-left transition cursor-pointer ${
                      isSelected
                        ? 'border-amber-500 bg-amber-50 text-slate-950 font-black'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <MarketplaceIcon
                      name={isSelected ? 'check' : 'plus'}
                      className="mr-1 inline h-3.5 w-3.5 align-text-bottom"
                    />
                    {amenity}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {currentStep === 6 && (
          <div className="bg-white p-6 rounded-2xl border border-slate-200 space-y-6">
            <h3 className="font-heading font-black text-lg text-slate-900">
              6. Pricing &amp; Financials
            </h3>

            {listing.purpose === 'sale' ? (
              <div className="space-y-2">
                <label
                  htmlFor="price-sale-input"
                  className="block text-xs font-bold text-slate-800"
                >
                  Total Sale Price (₹ Rupees) <span className="text-red-500">*</span>
                </label>
                <input
                  id="price-sale-input"
                  type="number"
                  min={0}
                  value={salePriceRupees}
                  onChange={(e) => {
                    setSalePriceRupees(e.target.value);
                    const rupees = parseFloat(e.target.value) || 0;
                    handleAutoSave({
                      ...listing,
                      pricing: {
                        ...listing.pricing,
                        salePricePaise: Math.round(rupees * 100),
                      },
                    });
                  }}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-base font-black text-slate-900"
                />
                <p className="text-xs font-bold text-emerald-700">
                  Formatted Display: {formatINR((parseFloat(salePriceRupees) || 0) * 100)}
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                <label htmlFor="rent-input" className="block text-xs font-bold text-slate-800">
                  Monthly Rent (₹ Rupees) <span className="text-red-500">*</span>
                </label>
                <input
                  id="rent-input"
                  type="number"
                  min={0}
                  value={rentRupees}
                  onChange={(e) => {
                    setRentRupees(e.target.value);
                    const rupees = parseFloat(e.target.value) || 0;
                    handleAutoSave({
                      ...listing,
                      pricing: {
                        ...listing.pricing,
                        monthlyRentPaise: Math.round(rupees * 100),
                      },
                    });
                  }}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-base font-black text-slate-900"
                />
                <p className="text-xs font-bold text-emerald-700">
                  Formatted Rent: {formatINR((parseFloat(rentRupees) || 0) * 100)} / month
                </p>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {listing.purpose === 'rent' && (
                <div className="space-y-1.5">
                  <label htmlFor="price-deposit" className="block text-xs font-bold text-slate-800">
                    Security deposit (₹)
                  </label>
                  <input
                    id="price-deposit"
                    type="number"
                    min={0}
                    value={rupeesOrBlank(listing.pricing.securityDepositPaise)}
                    onChange={(e) =>
                      handleAutoSave({
                        ...listing,
                        pricing: {
                          ...listing.pricing,
                          securityDepositPaise: paiseOrUnset(e.target.value),
                        },
                      })
                    }
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm font-medium"
                  />
                </div>
              )}

              {listing.purpose === 'rent' && (
                <div className="space-y-1.5">
                  <label
                    htmlFor="price-available"
                    className="block text-xs font-bold text-slate-800"
                  >
                    Available from
                  </label>
                  <input
                    id="price-available"
                    type="date"
                    value={listing.pricing.availableFromDate ?? ''}
                    onChange={(e) =>
                      handleAutoSave({
                        ...listing,
                        pricing: {
                          ...listing.pricing,
                          availableFromDate: e.target.value || undefined,
                        },
                      })
                    }
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm font-medium"
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <label
                  htmlFor="price-maintenance"
                  className="block text-xs font-bold text-slate-800"
                >
                  Maintenance per month (₹)
                </label>
                <input
                  id="price-maintenance"
                  type="number"
                  min={0}
                  value={rupeesOrBlank(listing.pricing.maintenanceChargesPaise)}
                  onChange={(e) =>
                    handleAutoSave({
                      ...listing,
                      pricing: {
                        ...listing.pricing,
                        maintenanceChargesPaise: paiseOrUnset(e.target.value),
                      },
                    })
                  }
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm font-medium"
                />
              </div>
            </div>

            <label className="flex items-center gap-3 min-h-11 text-sm font-bold text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={listing.pricing.isPriceNegotiable}
                onChange={(e) =>
                  handleAutoSave({
                    ...listing,
                    pricing: { ...listing.pricing, isPriceNegotiable: e.target.checked },
                  })
                }
                className="h-5 w-5 accent-brand-ink"
              />
              {listing.purpose === 'sale' ? 'Price is negotiable' : 'Rent is negotiable'}
            </label>
          </div>
        )}

        {currentStep === 7 && (
          <div className="bg-white p-6 rounded-2xl border border-slate-200 space-y-6">
            <h3 className="font-heading font-black text-lg text-slate-900">
              7. Photos &amp; Media Uploads
            </h3>
            <p className="text-xs text-slate-600 font-medium">
              High-resolution property photos increase buyer inquiries by up to 3x.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {listing.media.photos.map((img) => (
                <div
                  key={img.id}
                  className="relative rounded-xl overflow-hidden border border-slate-200"
                >
                  <img
                    src={photoAt(img.url, 480)}
                    alt={img.caption || 'Property'}
                    className="w-full h-32 object-cover"
                  />
                  {img.isCover && (
                    <span className="absolute top-2 left-2 bg-amber-500 text-brand-ink text-[9px] font-black px-2 py-0.5 rounded">
                      COVER IMAGE
                    </span>
                  )}
                </div>
              ))}
            </div>

            <Button
              variant="outline"
              size="sm"
              onClick={async () => {
                const newPhoto = {
                  id: `img-${Date.now()}`,
                  url: 'https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&w=800&q=80',
                  caption: 'Exterior Photo',
                  isCover: listing.media.photos.length === 0,
                  order: listing.media.photos.length + 1,
                };
                handleAutoSave({
                  ...listing,
                  media: {
                    ...listing.media,
                    photos: [...listing.media.photos, newPhoto],
                  },
                });
              }}
              className="text-xs font-bold"
            >
              + Add Sample Photo
            </Button>
          </div>
        )}

        {currentStep === 8 && (
          <div className="bg-white p-6 rounded-2xl border border-slate-200 space-y-6">
            <div className="border-b border-slate-100 pb-3 flex items-center justify-between">
              <h3 className="font-heading font-black text-lg text-slate-900">
                8. Property Authorization
              </h3>
              <PrivacyBadge type="private" label="Private Legal Docs" />
            </div>

            <DocumentUploadCard
              label="Listing Authorization Letter / Agreement (PDF/JPG)"
              description="Upload owner authorization letter confirming your representation"
              documentMeta={listing.authorization.agentAuthDoc}
              onUploadSuccess={(meta) =>
                handleAutoSave({
                  ...listing,
                  authorization: { ...listing.authorization, agentAuthDoc: meta },
                })
              }
              onRemove={() =>
                handleAutoSave({
                  ...listing,
                  authorization: { ...listing.authorization, agentAuthDoc: undefined },
                })
              }
            />

            <div className="pt-4 border-t border-slate-100">
              <ReferralCodeInput
                value={listing.referralCode ?? ''}
                ownAgentCode={DEMO_AGENT_CODE}
                onChange={(code) => handleAutoSave({ ...listing, referralCode: code })}
              />
            </div>
          </div>
        )}

        {currentStep === 9 && (
          <div className="bg-white p-6 rounded-2xl border border-slate-200 space-y-4">
            <h3 className="font-heading font-black text-lg text-slate-900">
              9. Inquirer Contact Preferences
            </h3>

            <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs font-medium text-amber-950">
              <MarketplaceIcon name="lock" className="inline h-3.5 w-3.5 align-text-bottom" />{' '}
              Contact Gating: Buyers can only request Phone Reveals or send direct Messages.
            </div>

            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={listing.contactPreferences.allowPhoneReveal}
                onChange={(e) =>
                  handleAutoSave({
                    ...listing,
                    contactPreferences: {
                      ...listing.contactPreferences,
                      allowPhoneReveal: e.target.checked,
                    },
                  })
                }
                className="w-4 h-4 accent-amber-500 rounded cursor-pointer"
              />
              <span className="text-xs font-bold text-slate-800">
                Allow Phone Reveal to Subscribed Buyers
              </span>
            </label>
          </div>
        )}

        {currentStep === 10 && (
          <div className="bg-white p-6 rounded-2xl border border-slate-200 space-y-6">
            <h3 className="font-heading font-black text-lg text-slate-900">
              10. Review &amp; Submit Listing
            </h3>

            <div className="bg-slate-50 p-5 rounded-2xl border border-slate-200 text-xs font-medium space-y-3">
              <p>
                Title:{' '}
                <strong className="text-slate-900">
                  {listing.basicDetails.title || 'Untitled'}
                </strong>
              </p>
              <p>
                Locality:{' '}
                <strong className="text-slate-900">
                  {listing.location.localityPublic}, {listing.location.city}
                </strong>
              </p>
              <p>
                Price / Rent:{' '}
                <strong className="text-slate-900">
                  {listing.purpose === 'sale'
                    ? formatINR(listing.pricing.salePricePaise || 0)
                    : `${formatINR(listing.pricing.monthlyRentPaise || 0)}/mo`}
                </strong>
              </p>
            </div>

            <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200">
              <Button
                variant="outline"
                size="sm"
                onClick={() => navigate(`/agent/listings/${listing.id}/preview`)}
                className="text-xs font-bold"
              >
                <MarketplaceIcon name="eye" className="inline h-3.5 w-3.5 align-text-bottom" /> Full
                Listing Preview
              </Button>
              <Button
                variant="primary"
                size="sm"
                isLoading={isSubmitting}
                onClick={handleSubmitForReview}
                className="text-xs font-black bg-amber-500 hover:bg-amber-600 text-brand-ink px-6 py-2.5 rounded-xl cursor-pointer"
              >
                Submit Listing for Moderation Review →
              </Button>
            </div>
          </div>
        )}

        <div className="flex items-center justify-between pt-4 border-t border-slate-200">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={currentStep === 1}
            onClick={() => setCurrentStep((prev) => Math.max(1, prev - 1))}
            className="text-xs font-bold"
          >
            ← Previous Step
          </Button>

          {currentStep < 10 && (
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={() => setCurrentStep((prev) => Math.min(10, prev + 1))}
              className="text-xs font-black bg-amber-500 hover:bg-amber-600 text-brand-ink px-6 py-2.5 rounded-xl cursor-pointer"
            >
              Next Step →
            </Button>
          )}
        </div>
      </div>
    </AgentWorkspaceShell>
  );
}

// Route module: the framework renders the default export for this path.
export default AgentPropertyFormPage;
