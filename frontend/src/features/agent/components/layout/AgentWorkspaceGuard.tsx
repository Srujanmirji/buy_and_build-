import React, { useEffect, useState } from 'react';
import { Navigate, useLocation } from 'react-router';
import { AgentService } from '../../agentService';
import type { AgentApplication } from '../../types';
import { Button } from '@buybuild/ui/Button';

interface AgentWorkspaceGuardProps {
  children: React.ReactNode;
}

export const AgentWorkspaceGuard: React.FC<AgentWorkspaceGuardProps> = ({ children }) => {
  const location = useLocation();
  const [application, setApplication] = useState<AgentApplication | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const app = AgentService.loadApplication();
    setApplication(app);
    setIsLoading(false);
  }, []);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="flex items-center gap-3 text-sm font-bold text-slate-600">
          <span className="w-5 h-5 border-2 border-amber-500 border-t-transparent rounded-full animate-spin" />
          <span>Verifying Agent Workspace Credentials...</span>
        </div>
      </div>
    );
  }

  // Guard Rule 1: No application or not_started -> redirect to login preserving destination
  if (!application || application.status === 'not_started') {
    return (
      <Navigate to={`/agent/login?redirect=${encodeURIComponent(location.pathname)}`} replace />
    );
  }

  // Guard Rule 2: Draft application -> redirect to onboarding
  if (application.status === 'draft') {
    return <Navigate to="/agent/onboarding/agent-type" replace />;
  }

  // Guard Rule 3: Submitted, Identity Review, Professional Review, More Info Required, Rejected -> redirect to status tracking
  if (
    application.status === 'submitted' ||
    application.status === 'identity_review' ||
    application.status === 'professional_review' ||
    application.status === 'more_info_required' ||
    application.status === 'rejected' ||
    application.status === 'reverification_required'
  ) {
    return <Navigate to="/agent/application-status" replace />;
  }

  // Guard Rule 4: Suspended -> Restricted Workspace State
  if (application.status === 'temporarily_suspended') {
    return (
      <div
        className="min-h-screen bg-slate-50 flex items-center justify-center p-4"
        data-testid="workspace-suspended"
      >
        <div className="max-w-md w-full bg-white rounded-3xl border border-rose-200 p-8 shadow-xl space-y-5 text-center">
          <div className="w-16 h-16 bg-rose-100 text-rose-700 rounded-full flex items-center justify-center text-3xl font-bold mx-auto">
            🚫
          </div>
          <div className="space-y-2">
            <h2 className="font-heading font-black text-2xl text-slate-900">
              Agent Access Temporarily Suspended
            </h2>
            <p className="text-xs text-slate-600 font-medium leading-relaxed">
              Your Real Estate Agent workspace access has been temporarily suspended pending routine
              compliance audit.
            </p>
          </div>
          <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 text-left text-xs font-semibold text-slate-700 space-y-1">
            <span>Next Safe Actions:</span>
            <ul className="list-disc list-inside space-y-1 text-slate-600 font-medium text-[11px]">
              <li>Contact Buy N Build Compliance Helpdesk</li>
              <li>Review the latest agent verification requirements</li>
            </ul>
          </div>
          <div className="flex justify-center gap-3 pt-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => (window.location.href = '/support')}
              className="text-xs font-bold"
            >
              Contact Agent Support
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => (window.location.href = '/properties')}
              className="text-xs font-black bg-amber-500 text-brand-ink"
            >
              Return to Marketplace
            </Button>
          </div>
        </div>
      </div>
    );
  }

  // Guard Rule 5: Approved -> Allow Workspace Access
  return <>{children}</>;
};
