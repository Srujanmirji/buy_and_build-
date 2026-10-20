import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Button } from '@buybuild/ui/Button';
import { Card } from '@buybuild/ui/Card';
import { Badge } from '@buybuild/ui/Badge';
import { AgentService } from '../agent.service';
import { StatusBadge } from '../components/common/StatusBadge';
import type { AgentApplication, ApplicationStatus } from '../types';
import { MarketplaceIcon } from '../../../shared/components/MarketplaceIcon';

export function AgentStatusPage() {
  const navigate = useNavigate();
  const [application, setApplication] = useState<AgentApplication | null>(null);

  useEffect(() => {
    document.title = 'Application Status — Buy N Build Agent Centre';
    window.scrollTo(0, 0);
    setApplication(AgentService.loadApplication());
  }, []);

  if (!application) return null;

  const handleSimulateStatus = (newStatus: ApplicationStatus) => {
    const updated = AgentService.forceStatus(newStatus);
    setApplication({ ...updated });
  };

  const statusList: { status: ApplicationStatus; label: string }[] = [
    { status: 'draft', label: 'Draft' },
    { status: 'submitted', label: 'Submitted' },
    { status: 'identity_review', label: 'Identity Review' },
    { status: 'professional_review', label: 'Professional Review' },
    { status: 'more_info_required', label: 'More Info Required' },
    { status: 'approved', label: 'Approved' },
    { status: 'rejected', label: 'Rejected' },
    { status: 'temporarily_suspended', label: 'Suspended' },
    { status: 'reverification_required', label: 'Reverification' },
  ];

  return (
    <div
      className="bg-slate-50 min-h-screen py-12 px-4 sm:px-6 lg:px-8"
      data-testid="agent-status-page"
    >
      <div className="max-w-4xl mx-auto space-y-8">
        <div className="flex items-center justify-between">
          <Link
            to="/"
            className="flex items-center gap-2 font-heading font-black text-slate-900 text-lg"
          >
            <span>Buy N Build</span>
            <span className="bg-amber-500 text-brand-ink text-[10px] font-black px-2 py-0.5 rounded-full uppercase">
              AGENT CENTRE
            </span>
          </Link>

          <Link to="/properties" className="text-xs font-bold text-slate-600 hover:text-slate-900">
            ← Return to Marketplace
          </Link>
        </div>

        {/* Status Simulator Bar for Testing */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm space-y-2">
          <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
            TEST STATUS VARIANT SIMULATOR
          </span>
          <div className="flex flex-wrap gap-2">
            {statusList.map((item) => (
              <button
                key={item.status}
                type="button"
                onClick={() => handleSimulateStatus(item.status)}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  application.status === item.status
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <Card className="p-8 bg-white border border-slate-200 rounded-3xl shadow-lg space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-100 pb-6">
            <div className="space-y-1">
              <span className="text-[10px] font-extrabold uppercase text-slate-400 block">
                APPLICATION REF: {application.referenceNumber}
              </span>
              <h1 className="font-heading font-black text-2xl text-slate-900">
                Agent Application Status
              </h1>
            </div>
            <StatusBadge status={application.status} />
          </div>

          {application.status === 'approved' && (
            <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-6 space-y-6">
              <div className="space-y-2">
                <Badge variant="primary" className="bg-emerald-700 text-white font-black">
                  <MarketplaceIcon name="check" className="inline h-3.5 w-3.5 align-text-bottom" />{' '}
                  VERIFICATION APPROVED &amp; ACTIVE
                </Badge>
                <h2 className="font-heading font-bold text-xl text-slate-900">
                  Welcome to Buy N Build Real Estate Agent Network!
                </h2>
                <p className="text-xs text-slate-600 font-medium leading-relaxed">
                  Your identity and agent credentials have been approved. Your public agent profile
                  and lead workspace are active.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
                <div className="bg-white p-4 rounded-xl border border-emerald-200 space-y-1">
                  <span className="text-xs font-bold text-slate-900 block">
                    <MarketplaceIcon
                      name="check"
                      className="inline h-3.5 w-3.5 align-text-bottom"
                    />{' '}
                    Agent Profile
                  </span>
                  <span className="text-[11px] text-emerald-700 font-semibold">
                    Enabled &amp; Public
                  </span>
                </div>
                <div className="bg-white p-4 rounded-xl border border-emerald-200 space-y-1">
                  <span className="text-xs font-bold text-slate-900 block">
                    <MarketplaceIcon
                      name="check"
                      className="inline h-3.5 w-3.5 align-text-bottom"
                    />{' '}
                    Property Listings
                  </span>
                  <span className="text-[11px] text-emerald-700 font-semibold">
                    Listing Access Active
                  </span>
                </div>
                <div className="bg-white p-4 rounded-xl border border-emerald-200 space-y-1">
                  <span className="text-xs font-bold text-slate-900 block">
                    <MarketplaceIcon
                      name="check"
                      className="inline h-3.5 w-3.5 align-text-bottom"
                    />{' '}
                    Lead Workspace
                  </span>
                  <span className="text-[11px] text-emerald-700 font-semibold">
                    Direct Inquiry Enabled
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Button
                  type="button"
                  variant="primary"
                  onClick={() => alert('Opening Create First Property Listing Modal')}
                  className="bg-amber-500 hover:bg-amber-600 text-brand-ink font-black text-xs px-5 py-2.5 rounded-xl cursor-pointer"
                >
                  <MarketplaceIcon name="plus" className="inline h-3.5 w-3.5 align-text-bottom" />{' '}
                  Create First Property
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => navigate('/agent/onboarding/public-profile')}
                  className="text-xs font-bold bg-white"
                >
                  Complete Public Profile
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => alert('Opening Agent Workspace Dashboard')}
                  className="text-xs font-bold bg-white"
                >
                  Open Agent Workspace
                </Button>
              </div>
            </div>
          )}

          {(application.status === 'submitted' ||
            application.status === 'identity_review' ||
            application.status === 'professional_review') && (
            <div className="bg-sky-50 border border-sky-200 rounded-2xl p-6 space-y-4">
              <h2 className="font-heading font-bold text-lg text-slate-900">
                Application Under Active Verification Review
              </h2>
              <p className="text-xs text-slate-600 font-medium leading-relaxed">
                Our compliance specialists are inspecting your submitted identity and authorization
                documents.
              </p>
              <div className="flex items-center gap-3 text-xs font-bold text-slate-700 pt-2">
                <span>
                  <MarketplaceIcon name="clock" className="inline h-3.5 w-3.5 align-text-bottom" />{' '}
                  Submitted: {new Date(application.submittedAt || Date.now()).toLocaleDateString()}
                </span>
                <span>•</span>
                <span>
                  <MarketplaceIcon name="mail" className="inline h-3.5 w-3.5 align-text-bottom" />{' '}
                  Notification via SMS &amp; Email
                </span>
              </div>
            </div>
          )}

          {application.status === 'more_info_required' && (
            <div className="bg-amber-50 border border-amber-300 rounded-2xl p-6 space-y-4">
              <h2 className="font-heading font-bold text-lg text-amber-950">
                Action Required: Additional Information Requested
              </h2>
              <p className="text-xs text-slate-700 font-medium leading-relaxed">
                Please re-upload the requested identity or authorization document to complete
                verification.
              </p>
              <Button
                type="button"
                variant="primary"
                onClick={() => navigate('/agent/onboarding/identity')}
                className="bg-amber-500 hover:bg-amber-600 text-brand-ink font-black text-xs px-6 py-2.5 rounded-xl cursor-pointer"
              >
                Update Documents &amp; Re-submit →
              </Button>
            </div>
          )}

          {application.status === 'rejected' && (
            <div className="bg-rose-50 border border-rose-200 rounded-2xl p-6 space-y-4">
              <h2 className="font-heading font-bold text-lg text-rose-950">
                Application Status: Not Approved
              </h2>
              <p className="text-xs text-slate-700 font-medium leading-relaxed">
                Your application could not be verified with the provided documents. Please ensure
                all documents are clear, current, and match the submitted information.
              </p>
              <Button
                type="button"
                variant="outline"
                onClick={() => navigate('/agent/onboarding/agent-type')}
                className="text-xs font-bold border-rose-300 text-rose-800"
              >
                Re-apply with Updated Details
              </Button>
            </div>
          )}

          {application.status === 'draft' && (
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-6 space-y-4">
              <h2 className="font-heading font-bold text-lg text-slate-900">
                Draft Onboarding In Progress
              </h2>
              <p className="text-xs text-slate-600 font-medium leading-relaxed">
                You have an un-submitted draft application saved in local storage.
              </p>
              <Button
                type="button"
                variant="primary"
                onClick={() => navigate('/agent/onboarding/agent-type')}
                className="bg-amber-500 hover:bg-amber-600 text-brand-ink font-black text-xs px-6 py-2.5 rounded-xl cursor-pointer"
              >
                Resume Application →
              </Button>
            </div>
          )}

          <div className="border-t border-slate-100 pt-6 space-y-3">
            <h3 className="font-bold text-slate-900 text-sm">Submitted Application Summary</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs text-slate-600 font-medium bg-slate-50 p-4 rounded-xl">
              <div>
                <span className="text-slate-400 block text-[10px] uppercase">APPLICANT</span>
                <strong className="text-slate-900">{application.account.fullLegalName}</strong>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px] uppercase">AGENT TYPE</span>
                <strong className="text-slate-900 capitalize">
                  {application.agentType.replace(/_/g, ' ')}
                </strong>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px] uppercase">OPERATING CITY</span>
                <strong className="text-slate-900">{application.professional.primaryCity}</strong>
              </div>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}

// Route module: the framework renders the default export for this path.
export default AgentStatusPage;
