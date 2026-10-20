import { useEffect, useState } from 'react';
import { useNavigate, Link } from 'react-router';
import { Card } from '@buybuild/ui/Card';
import { Badge } from '@buybuild/ui/Badge';
import { Button } from '@buybuild/ui/Button';
import { AgentWorkspaceShell } from '../components/layout/AgentWorkspaceShell';
import { AgentService } from '../agent.service';
import { AgentPropertyService } from '../agent-property.service';
import type { AgentPropertyListing } from '../types';
import { MarketplaceIcon } from '../../../shared/components/MarketplaceIcon';

export function AgentDashboardPage() {
  const navigate = useNavigate();
  const [listings, setListings] = useState<AgentPropertyListing[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const application = AgentService.loadApplication();
  const agentName = application.account.fullLegalName || 'Real Estate Agent';

  useEffect(() => {
    document.title = 'Agent Workspace Overview — Buy N Build';
    try {
      const data = AgentPropertyService.loadProperties();
      setListings(data);
      setIsLoading(false);
    } catch {
      setError('Failed to load property portfolio. Please try again.');
      setIsLoading(false);
    }
  }, []);

  if (isLoading) {
    return (
      <AgentWorkspaceShell title="Agent Workspace Overview" showAddPropertyButton={false}>
        <div className="space-y-6 animate-pulse">
          <div className="h-32 bg-slate-200 rounded-3xl" />
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div className="h-24 bg-slate-200 rounded-2xl" />
            <div className="h-24 bg-slate-200 rounded-2xl" />
            <div className="h-24 bg-slate-200 rounded-2xl" />
            <div className="h-24 bg-slate-200 rounded-2xl" />
          </div>
        </div>
      </AgentWorkspaceShell>
    );
  }

  if (error) {
    return (
      <AgentWorkspaceShell title="Agent Workspace Overview">
        <div className="p-6 bg-rose-50 border border-rose-200 rounded-2xl text-center space-y-4">
          <p className="text-sm font-bold text-rose-700">
            <MarketplaceIcon name="alert" className="inline h-3.5 w-3.5 align-text-bottom" />{' '}
            {error}
          </p>
          <Button
            size="sm"
            variant="outline"
            onClick={() => window.location.reload()}
            className="text-xs font-bold"
          >
            Retry Loading Dashboard
          </Button>
        </div>
      </AgentWorkspaceShell>
    );
  }

  const publishedCount = listings.filter((l) => l.status === 'published').length;
  const draftCount = listings.filter((l) => l.status === 'draft').length;
  const reviewCount = listings.filter(
    (l) => l.status === 'under_review' || l.status === 'pending_review',
  ).length;
  const changesRequiredCount = listings.filter((l) => l.status === 'changes_required').length;
  const totalEnquiries = listings.reduce((acc, curr) => acc + curr.metrics.enquiryCount, 0);

  const isNewAgent = listings.length === 0;

  return (
    <AgentWorkspaceShell title="Agent Workspace Overview">
      <div className="space-y-8" data-testid="agent-dashboard">
        <div className="bg-gradient-to-r from-brand-ink via-brand-green-dark to-slate-950 text-white p-6 sm:p-8 rounded-3xl shadow-lg relative overflow-hidden space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 relative z-10">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Badge
                  variant="primary"
                  className="bg-emerald-800 text-emerald-200 border-emerald-700 text-[10px] font-bold uppercase"
                >
                  VERIFIED REAL ESTATE AGENT
                </Badge>
              </div>
              <h2 className="font-heading font-black text-2xl sm:text-3xl text-white">
                Welcome back, {agentName}!
              </h2>
              <p className="text-xs sm:text-sm text-emerald-100/90 font-medium">
                Manage your real estate listings, inspect buyer inquiries, and update property
                availability.
              </p>
            </div>

            <div className="flex flex-wrap gap-2 shrink-0">
              <Button
                variant="primary"
                size="sm"
                onClick={() => navigate('/agent/listings/new')}
                className="bg-amber-500 hover:bg-amber-600 text-brand-ink font-black text-xs px-5 py-2.5 rounded-xl border-none cursor-pointer"
              >
                + Add New Property
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => navigate('/agent/onboarding/public-profile')}
                className="text-xs font-bold text-white border-white/30 bg-white/10 hover:bg-white/20"
              >
                Preview Profile
              </Button>
            </div>
          </div>
        </div>

        {isNewAgent ? (
          <Card
            className="p-8 bg-white border border-slate-200 rounded-3xl shadow-sm space-y-6 text-center"
            data-testid="dashboard-new-agent-empty"
          >
            <div className="w-16 h-16 bg-amber-100 text-amber-800 rounded-full flex items-center justify-center font-bold mx-auto">
              <MarketplaceIcon name="building" className="h-8 w-8" />
            </div>

            <div className="space-y-2 max-w-md mx-auto">
              <h3 className="font-heading font-black text-xl text-slate-900">
                Welcome to Your Agent Workspace!
              </h3>
              <p className="text-xs text-slate-600 font-medium leading-relaxed">
                Your Agent profile is verified and active. Create your first property listing to
                start receiving direct buyer inquiries.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-3xl mx-auto pt-4">
              <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 text-left space-y-2">
                <span className="text-2xl">1️⃣</span>
                <h4 className="font-bold text-xs text-slate-900">Create First Property</h4>
                <p className="text-[11px] text-slate-600">
                  List apartments, villas, plots, or commercial spaces for sale or rent.
                </p>
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => navigate('/agent/listings/new')}
                  className="w-full text-xs font-black bg-amber-500 text-brand-ink mt-2"
                >
                  Add Property →
                </Button>
              </div>

              <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 text-left space-y-2">
                <span className="text-2xl">2️⃣</span>
                <h4 className="font-bold text-xs text-slate-900">Complete Public Profile</h4>
                <p className="text-[11px] text-slate-600">
                  Customize your bio, headline, and local operating specializations.
                </p>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => navigate('/agent/onboarding/public-profile')}
                  className="w-full text-xs font-bold mt-2"
                >
                  Edit Profile →
                </Button>
              </div>

              <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 text-left space-y-2">
                <span className="text-2xl">3️⃣</span>
                <h4 className="font-bold text-xs text-slate-900">Contact Preferences</h4>
                <p className="text-[11px] text-slate-600">
                  Configure phone reveal, email alerts, and preferred contact hours.
                </p>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => navigate('/agent/onboarding/contact-preferences')}
                  className="w-full text-xs font-bold mt-2"
                >
                  Preferences →
                </Button>
              </div>
            </div>
          </Card>
        ) : (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <Card className="p-5 bg-white border border-slate-200 rounded-2xl space-y-2 shadow-sm">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
                  ACTIVE PUBLISHED
                </span>
                <div className="flex items-baseline justify-between">
                  <span className="font-heading font-black text-3xl text-emerald-600">
                    {publishedCount}
                  </span>
                  <span className="text-xs font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full">
                    Live
                  </span>
                </div>
              </Card>

              <Card className="p-5 bg-white border border-slate-200 rounded-2xl space-y-2 shadow-sm">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
                  DRAFT LISTINGS
                </span>
                <div className="flex items-baseline justify-between">
                  <span className="font-heading font-black text-3xl text-slate-700">
                    {draftCount}
                  </span>
                  <span className="text-xs font-bold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-full">
                    In Progress
                  </span>
                </div>
              </Card>

              <Card className="p-5 bg-white border border-slate-200 rounded-2xl space-y-2 shadow-sm">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
                  UNDER REVIEW
                </span>
                <div className="flex items-baseline justify-between">
                  <span className="font-heading font-black text-3xl text-sky-600">
                    {reviewCount}
                  </span>
                  <span className="text-xs font-bold text-sky-700 bg-sky-100 px-2 py-0.5 rounded-full">
                    Pending
                  </span>
                </div>
              </Card>

              <Card className="p-5 bg-white border border-slate-200 rounded-2xl space-y-2 shadow-sm">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
                  ACTION REQUIRED
                </span>
                <div className="flex items-baseline justify-between">
                  <span className="font-heading font-black text-3xl text-amber-600">
                    {changesRequiredCount}
                  </span>
                  <span className="text-xs font-bold text-amber-800 bg-amber-100 px-2 py-0.5 rounded-full">
                    Review Needed
                  </span>
                </div>
              </Card>
            </div>

            {/* Inquiries & Follow-ups Summary Placeholders */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <Card className="p-6 bg-white border border-slate-200 rounded-2xl space-y-3 shadow-sm">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <h3 className="font-heading font-bold text-base text-slate-900 flex items-center gap-2">
                    <MarketplaceIcon name="mail" className="h-4 w-4 shrink-0" /> Direct Buyer
                    Inquiries
                  </h3>
                  <Badge
                    variant="neutral"
                    className="text-[10px] bg-emerald-100 text-emerald-900 font-bold"
                  >
                    {totalEnquiries} Inquiries Total
                  </Badge>
                </div>
                <p className="text-xs text-slate-600 font-medium">
                  Verified buyers who clicked "Reveal Phone" or sent direct requirement forms.
                </p>
                <div className="bg-slate-50 p-4 rounded-xl text-xs font-semibold text-slate-700 space-y-2">
                  <div className="flex items-center justify-between">
                    <span>3BHK Banjara Hills Apartment:</span>
                    <strong className="text-slate-900">8 Phone Reveals</strong>
                  </div>
                  <div className="flex items-center justify-between border-t border-slate-200 pt-2">
                    <span>Commercial Office HITEC City:</span>
                    <strong className="text-slate-900">4 Phone Reveals</strong>
                  </div>
                </div>
              </Card>

              <Card className="p-6 bg-white border border-slate-200 rounded-2xl space-y-3 shadow-sm">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <h3 className="font-heading font-bold text-base text-slate-900 flex items-center gap-2">
                    <MarketplaceIcon name="file" className="h-4 w-4 shrink-0" /> Property
                    Availability Reminders
                  </h3>
                  <Badge variant="neutral" className="text-[10px]">
                    Active
                  </Badge>
                </div>
                <p className="text-xs text-slate-600 font-medium">
                  Keep property status updated to maintain buyer trust.
                </p>
                <div className="bg-amber-50 border border-amber-200 p-3 rounded-xl text-xs font-semibold text-amber-950 space-y-1">
                  <span>ℹ️ Listing Availability Check:</span>
                  <p className="text-[11px] font-medium text-amber-900">
                    Your 3 BHK Banjara Hills listing was last updated 7 days ago. Confirm if still
                    available for sale.
                  </p>
                </div>
              </Card>
            </div>

            <div className="bg-white p-6 rounded-2xl border border-slate-200 space-y-4 shadow-sm">
              <h3 className="font-heading font-bold text-base text-slate-900">
                Workspace Quick Actions
              </h3>
              <div className="flex flex-wrap gap-3">
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => navigate('/agent/listings/new')}
                  className="bg-amber-500 hover:bg-amber-600 text-brand-ink font-black text-xs px-4 py-2.5 rounded-xl cursor-pointer"
                >
                  <MarketplaceIcon name="plus" className="inline h-3.5 w-3.5 align-text-bottom" />{' '}
                  Add New Property
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => navigate('/agent/listings')}
                  className="text-xs font-bold"
                >
                  <MarketplaceIcon name="file" className="inline h-3.5 w-3.5 align-text-bottom" />{' '}
                  Manage All Listings
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => navigate('/agent/onboarding/public-profile')}
                  className="text-xs font-bold"
                >
                  <MarketplaceIcon name="edit" className="inline h-3.5 w-3.5 align-text-bottom" />{' '}
                  Edit Public Profile
                </Button>
                <Link
                  to="/support"
                  className="text-xs font-bold text-slate-700 border border-slate-300 px-4 py-2.5 rounded-xl hover:bg-slate-50 transition-colors"
                >
                  <MarketplaceIcon name="phone" className="inline h-3.5 w-3.5 align-text-bottom" />{' '}
                  Contact Support
                </Link>
              </div>
            </div>
          </>
        )}
      </div>
    </AgentWorkspaceShell>
  );
}

// Route module: the framework renders the default export for this path.
export default AgentDashboardPage;
