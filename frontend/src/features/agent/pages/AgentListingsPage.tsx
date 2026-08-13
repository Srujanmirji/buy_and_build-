import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { Card } from '@buybuild/ui/Card';
import { Badge } from '@buybuild/ui/Badge';
import { Button } from '@buybuild/ui/Button';
import { formatINR } from '../../../lib/formatters';
import { AgentWorkspaceShell } from '../components/layout/AgentWorkspaceShell';
import { AgentPropertyService } from '../agentPropertyService';
import type {
  AgentPropertyListing,
  ListingPurpose,
  ListingStatus,
  PropertyTypeOption,
} from '../types';

export function AgentListingsPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  // Read URL query params as source of truth
  const activeStatus = (searchParams.get('status') || 'all') as ListingStatus | 'all';
  const activePurpose = (searchParams.get('purpose') || 'all') as ListingPurpose | 'all';
  const activeType = (searchParams.get('type') || 'all') as PropertyTypeOption | 'all';
  const searchQuery = searchParams.get('q') || '';
  const sortBy = (searchParams.get('sort') || 'recently_updated') as
    | 'recently_updated'
    | 'oldest_updated'
    | 'newest_created'
    | 'price_low_high'
    | 'price_high_low'
    | 'most_enquiries';

  const [listings, setListings] = useState<AgentPropertyListing[]>([]);
  const [selectedListingForModal, setSelectedListingForModal] = useState<{
    listing: AgentPropertyListing;
    action: 'pause' | 'resume' | 'archive' | 'duplicate' | 'submit';
  } | null>(null);

  useEffect(() => {
    document.title = 'Manage Property Listings — Buy N Build';
    const list = AgentPropertyService.listProperties({
      status: activeStatus,
      purpose: activePurpose,
      propertyType: activeType,
      searchQuery,
      sortBy,
    });
    setListings(list);
  }, [activeStatus, activePurpose, activeType, searchQuery, sortBy]);

  const updateFilterParam = (key: string, val: string) => {
    const next = new URLSearchParams(searchParams);
    if (val === 'all' || !val) {
      next.delete(key);
    } else {
      next.set(key, val);
    }
    setSearchParams(next);
  };

  const handleActionExecute = async () => {
    if (!selectedListingForModal) return;
    const { listing, action } = selectedListingForModal;

    if (action === 'pause') {
      await AgentPropertyService.pauseListing(listing.id);
    } else if (action === 'resume') {
      await AgentPropertyService.resumeListing(listing.id);
    } else if (action === 'archive') {
      await AgentPropertyService.archiveListing(listing.id);
    } else if (action === 'duplicate') {
      await AgentPropertyService.duplicateListing(listing.id);
    } else if (action === 'submit') {
      await AgentPropertyService.submitListingForReview(listing.id);
    }

    setSelectedListingForModal(null);
    // Reload filtered list
    setListings(
      AgentPropertyService.listProperties({
        status: activeStatus,
        purpose: activePurpose,
        propertyType: activeType,
        searchQuery,
        sortBy,
      }),
    );
  };

  const renderStatusBadge = (status: ListingStatus) => {
    switch (status) {
      case 'published':
        return (
          <Badge variant="primary" className="bg-emerald-700 text-white font-bold">
            Published
          </Badge>
        );
      case 'pending_review':
      case 'under_review':
        return (
          <Badge variant="neutral" className="bg-sky-100 text-sky-800 font-bold">
            Under Review
          </Badge>
        );
      case 'changes_required':
        return (
          <Badge variant="secondary" className="bg-amber-100 text-amber-900 font-bold">
            Changes Required
          </Badge>
        );
      case 'draft':
        return (
          <Badge variant="neutral" className="bg-slate-100 text-slate-700 font-bold">
            Draft
          </Badge>
        );
      case 'paused':
        return (
          <Badge variant="neutral" className="bg-slate-200 text-slate-800 font-bold">
            Paused
          </Badge>
        );
      case 'archived':
        return (
          <Badge variant="neutral" className="bg-slate-300 text-slate-900 font-bold">
            Archived
          </Badge>
        );
      default:
        return (
          <Badge variant="neutral" className="bg-slate-100 text-slate-700 capitalize">
            {status.replace(/_/g, ' ')}
          </Badge>
        );
    }
  };

  return (
    <AgentWorkspaceShell title="Property Listing Portfolio">
      <div className="space-y-6" data-testid="agent-listings-page">
        {/* Top Control Bar & Filters */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-4">
          {/* Search & Main Filter Controls */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
            <div className="flex-1 relative">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => updateFilterParam('q', e.target.value)}
                placeholder="Search listing title, ID, or locality..."
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-amber-500 font-medium"
              />
              <span className="absolute left-3.5 top-2.5 text-slate-400 text-sm">🔍</span>
            </div>

            <div className="flex items-center gap-3">
              <select
                value={activePurpose}
                onChange={(e) => updateFilterParam('purpose', e.target.value)}
                className="px-3 py-2.5 rounded-xl border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white font-bold text-slate-800"
              >
                <option value="all">All Purposes (Sale &amp; Rent)</option>
                <option value="sale">For Sale</option>
                <option value="rent">For Rent</option>
              </select>

              <select
                value={sortBy}
                onChange={(e) => updateFilterParam('sort', e.target.value)}
                className="px-3 py-2.5 rounded-xl border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white font-bold text-slate-800"
              >
                <option value="recently_updated">Sort: Recently Updated</option>
                <option value="oldest_updated">Sort: Oldest Updated</option>
                <option value="newest_created">Sort: Newest Created</option>
                <option value="price_low_high">Price: Low to High</option>
                <option value="price_high_low">Price: High to Low</option>
                <option value="most_enquiries">Most Enquiries</option>
              </select>
            </div>
          </div>

          {/* Status Tabs */}
          <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-3">
            {[
              { id: 'all', label: 'All Listings' },
              { id: 'published', label: 'Published' },
              { id: 'under_review', label: 'Under Review' },
              { id: 'changes_required', label: 'Changes Required' },
              { id: 'draft', label: 'Drafts' },
              { id: 'paused', label: 'Paused' },
              { id: 'archived', label: 'Archived' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => updateFilterParam('status', tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  activeStatus === tab.id
                    ? 'bg-amber-500 text-brand-ink font-black shadow-2xs'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Empty Listings View */}
        {listings.length === 0 ? (
          <Card className="p-12 text-center bg-white border border-slate-200 rounded-3xl space-y-4">
            <div className="w-16 h-16 bg-slate-100 text-slate-400 rounded-full flex items-center justify-center text-3xl font-bold mx-auto">
              🏷️
            </div>
            <div className="space-y-1">
              <h3 className="font-heading font-black text-lg text-slate-900">No Listings Found</h3>
              <p className="text-xs text-slate-500 font-medium">
                No property listings match your selected search or filter parameters.
              </p>
            </div>
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                setSearchParams(new URLSearchParams());
              }}
              className="text-xs font-black bg-amber-500 text-brand-ink"
            >
              Reset Filters
            </Button>
          </Card>
        ) : (
          <>
            {/* Desktop Accessible Data Table */}
            <div className="hidden lg:block bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200 uppercase tracking-wider text-[10px]">
                  <tr>
                    <th className="py-3.5 px-4">Property Title</th>
                    <th className="py-3.5 px-4">Purpose / Type</th>
                    <th className="py-3.5 px-4">Locality</th>
                    <th className="py-3.5 px-4">Price / Rent</th>
                    <th className="py-3.5 px-4">Status</th>
                    <th className="py-3.5 px-4 text-center">Inquiries</th>
                    <th className="py-3.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {listings.map((item) => {
                    const priceFormatted =
                      item.purpose === 'sale'
                        ? item.pricing.salePricePaise
                          ? formatINR(item.pricing.salePricePaise)
                          : 'Price on Request'
                        : item.pricing.monthlyRentPaise
                          ? `${formatINR(item.pricing.monthlyRentPaise)}/mo`
                          : 'Rent on Request';

                    const coverImg =
                      item.media.photos.find((p) => p.isCover)?.url ||
                      item.media.photos[0]?.url ||
                      'https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?auto=format&fit=crop&w=300&q=80';

                    return (
                      <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3">
                            <img
                              src={coverImg}
                              alt={item.basicDetails.title}
                              className="w-12 h-12 object-cover rounded-xl border border-slate-200 shrink-0"
                            />
                            <div>
                              <strong className="text-slate-900 font-bold block line-clamp-1">
                                {item.basicDetails.title || 'Untitled Property'}
                              </strong>
                              <span className="text-[10px] text-slate-400 font-mono">
                                REF: {item.listingCode}
                              </span>
                            </div>
                          </div>
                        </td>

                        <td className="py-3 px-4 capitalize">
                          <span className="font-bold text-slate-800 block">
                            {item.purpose === 'sale' ? 'For Sale' : 'For Rent'}
                          </span>
                          <span className="text-[11px] text-slate-500">
                            {item.specifications.propertyType.replace(/_/g, ' ')}
                          </span>
                        </td>

                        <td className="py-3 px-4 text-slate-700 font-bold">
                          📍 {item.location.localityPublic}, {item.location.city}
                        </td>

                        <td className="py-3 px-4 font-black text-slate-900">{priceFormatted}</td>

                        <td className="py-3 px-4">{renderStatusBadge(item.status)}</td>

                        <td className="py-3 px-4 text-center font-bold text-slate-700">
                          {item.metrics.enquiryCount}
                        </td>

                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => navigate(`/agent/listings/${item.id}/preview`)}
                              className="text-slate-600 hover:text-slate-900 font-bold hover:underline cursor-pointer"
                            >
                              Preview
                            </button>
                            <button
                              type="button"
                              onClick={() => navigate(`/agent/listings/${item.id}/edit`)}
                              className="text-amber-700 hover:text-amber-900 font-bold hover:underline cursor-pointer"
                            >
                              Edit
                            </button>

                            {item.status === 'published' && (
                              <button
                                type="button"
                                onClick={() =>
                                  setSelectedListingForModal({ listing: item, action: 'pause' })
                                }
                                className="text-slate-500 hover:text-slate-800 font-bold hover:underline cursor-pointer"
                              >
                                Pause
                              </button>
                            )}

                            {item.status === 'paused' && (
                              <button
                                type="button"
                                onClick={() =>
                                  setSelectedListingForModal({ listing: item, action: 'resume' })
                                }
                                className="text-emerald-700 hover:text-emerald-900 font-bold hover:underline cursor-pointer"
                              >
                                Resume
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() =>
                                setSelectedListingForModal({ listing: item, action: 'duplicate' })
                              }
                              className="text-slate-500 hover:text-slate-800 font-bold hover:underline cursor-pointer"
                            >
                              Duplicate
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile & Tablet Property Cards */}
            <div className="lg:hidden space-y-4">
              {listings.map((item) => {
                const priceFormatted =
                  item.purpose === 'sale'
                    ? item.pricing.salePricePaise
                      ? formatINR(item.pricing.salePricePaise)
                      : 'Price on Request'
                    : item.pricing.monthlyRentPaise
                      ? `${formatINR(item.pricing.monthlyRentPaise)}/mo`
                      : 'Rent on Request';

                const coverImg =
                  item.media.photos.find((p) => p.isCover)?.url ||
                  item.media.photos[0]?.url ||
                  'https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?auto=format&fit=crop&w=400&q=80';

                return (
                  <Card
                    key={item.id}
                    className="p-4 bg-white border border-slate-200 rounded-2xl space-y-3 shadow-2xs"
                  >
                    <div className="flex gap-3">
                      <img
                        src={coverImg}
                        alt={item.basicDetails.title}
                        className="w-20 h-20 object-cover rounded-xl border border-slate-200 shrink-0"
                      />
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          {renderStatusBadge(item.status)}
                          <span className="text-[10px] font-mono text-slate-400">
                            {item.listingCode}
                          </span>
                        </div>
                        <h4 className="font-bold text-xs text-slate-900 line-clamp-1">
                          {item.basicDetails.title || 'Untitled Property'}
                        </h4>
                        <p className="text-xs font-black text-amber-900">{priceFormatted}</p>
                        <p className="text-[11px] text-slate-500 font-medium">
                          📍 {item.location.localityPublic}, {item.location.city}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between border-t border-slate-100 pt-2 text-xs">
                      <span className="text-[11px] font-bold text-slate-600">
                        📥 Inquiries: {item.metrics.enquiryCount}
                      </span>
                      <div className="flex gap-2 font-bold">
                        <button
                          type="button"
                          onClick={() => navigate(`/agent/listings/${item.id}/preview`)}
                          className="text-slate-700 underline"
                        >
                          Preview
                        </button>
                        <button
                          type="button"
                          onClick={() => navigate(`/agent/listings/${item.id}/edit`)}
                          className="text-amber-800 underline"
                        >
                          Edit
                        </button>
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          </>
        )}

        {/* Action Confirmation Modal */}
        {selectedListingForModal && (
          <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-sm w-full p-6 space-y-4 border border-slate-200 shadow-2xl">
              <h3 className="font-heading font-black text-lg text-slate-900 capitalize">
                Confirm Action: {selectedListingForModal.action} Listing
              </h3>
              <p className="text-xs text-slate-600 font-medium leading-relaxed">
                Are you sure you want to {selectedListingForModal.action} listing &ldquo;
                {selectedListingForModal.listing.basicDetails.title ||
                  selectedListingForModal.listing.listingCode}
                &rdquo;?
              </p>

              <div className="flex items-center justify-end gap-3 pt-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setSelectedListingForModal(null)}
                  className="text-xs font-bold"
                >
                  Cancel
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={handleActionExecute}
                  className="text-xs font-black bg-amber-500 text-brand-ink"
                >
                  Confirm &amp; Execute
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </AgentWorkspaceShell>
  );
}
