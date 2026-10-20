import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Badge } from '@buybuild/ui/Badge';
import { Button } from '@buybuild/ui/Button';
import { AgentService } from '../agent.service';
import type { AgentApplication } from '../types';
import { MarketplaceIcon } from '../../../shared/components/MarketplaceIcon';

export function AgentSubmittedPage() {
  const navigate = useNavigate();
  const [application, setApplication] = useState<AgentApplication | null>(null);

  useEffect(() => {
    document.title = 'Application Submitted — Buy N Build Agent Centre';
    window.scrollTo(0, 0);
    setApplication(AgentService.loadApplication());
  }, []);

  if (!application) return null;

  return (
    <div
      className="bg-slate-50 min-h-screen py-16 px-4 sm:px-6 lg:px-8 flex justify-center"
      data-testid="agent-submitted-page"
    >
      <div className="max-w-2xl w-full bg-white rounded-3xl border border-slate-200 p-8 sm:p-10 shadow-xl space-y-8 text-center">
        <div className="w-20 h-20 bg-emerald-100 text-emerald-700 rounded-full flex items-center justify-center font-black mx-auto shadow-sm">
          <MarketplaceIcon name="check" className="h-10 w-10" />
        </div>

        <div className="space-y-2">
          <Badge variant="primary" className="bg-emerald-800 text-white font-black">
            APPLICATION SUBMITTED SUCCESSFULLY
          </Badge>
          <h1 className="font-heading font-black text-2xl sm:text-3xl text-slate-900">
            Real Estate Agent Application Received
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 font-medium max-w-md mx-auto">
            Your application has been received and queued for identity and compliance verification.
          </p>
        </div>

        <div className="bg-slate-50 p-6 rounded-2xl border border-slate-200 text-left space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
            <div>
              <span className="text-[10px] font-bold uppercase text-slate-400 block">
                REFERENCE NUMBER
              </span>
              <span className="text-base font-black text-slate-900 font-mono">
                {application.referenceNumber}
              </span>
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase text-slate-400 block">
                SUBMISSION DATE
              </span>
              <span className="text-xs font-bold text-slate-800">
                {application.submittedAt
                  ? new Date(application.submittedAt).toLocaleDateString([], {
                      year: 'numeric',
                      month: 'short',
                      day: 'numeric',
                    })
                  : new Date().toLocaleDateString()}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs font-medium">
            <div>
              <span className="text-slate-500 block">Applicant Name:</span>
              <strong className="text-slate-900">{application.account.fullLegalName}</strong>
            </div>
            <div>
              <span className="text-slate-500 block">Agent Category:</span>
              <strong className="text-slate-900 capitalize">
                {application.agentType.replace(/_/g, ' ')}
              </strong>
            </div>
            <div>
              <span className="text-slate-500 block">Operating City:</span>
              <strong className="text-slate-900">{application.professional.primaryCity}</strong>
            </div>
            <div>
              <span className="text-slate-500 block">Application Status:</span>
              <strong className="text-slate-900 capitalize">{application.status}</strong>
            </div>
          </div>
        </div>

        <div className="text-left bg-emerald-50/50 p-6 rounded-2xl border border-emerald-200 space-y-3">
          <h3 className="font-heading font-bold text-sm text-slate-900 flex items-center gap-2">
            <MarketplaceIcon name="sliders" className="h-4 w-4 shrink-0" /> What Happens Next?
          </h3>
          <ul className="space-y-2 text-xs font-semibold text-slate-700">
            <li className="flex items-start gap-2">
              <span className="text-emerald-700 font-bold">1.</span>
              <span>
                Our compliance desk verifies uploaded identity and authorization documents.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <span className="text-emerald-700 font-bold">2.</span>
              <span>
                If additional details are required, you will receive an SMS and email notification.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <span className="text-emerald-700 font-bold">3.</span>
              <span>
                Upon approval, your Agent profile &amp; property listing access will be unlocked.
              </span>
            </li>
          </ul>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-4 pt-2">
          <Button
            type="button"
            variant="primary"
            onClick={() => navigate('/agent/application-status')}
            className="w-full sm:w-auto bg-amber-500 hover:bg-amber-600 text-brand-ink font-black px-6 py-3 rounded-xl text-xs shadow-md cursor-pointer"
          >
            View Application Status →
          </Button>

          <Button
            type="button"
            variant="outline"
            onClick={() => navigate('/properties')}
            className="w-full sm:w-auto text-xs font-bold"
          >
            Return to Marketplace
          </Button>

          <Link
            to="/support"
            className="text-xs font-bold text-slate-600 hover:text-slate-900 underline py-2"
          >
            Contact Agent Support
          </Link>
        </div>
      </div>
    </div>
  );
}

// Route module: the framework renders the default export for this path.
export default AgentSubmittedPage;
