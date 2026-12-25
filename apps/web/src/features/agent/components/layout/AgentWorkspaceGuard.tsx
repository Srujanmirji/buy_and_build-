import React, { useEffect, useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router';
import type { AgentStanding } from '@buybuild/contracts/types';
import { Button } from '@buybuild/ui/Button';
import { fetchAgentStanding } from '../../agent.api';
import { useSession } from '../../../../shared/stores/session.store';
import { KeepOnRefusal } from '../../../../shared/components/KeepOnRefusal';

/**
 * Who may open the agent workspace.
 *
 * This asked localStorage — `AgentService.loadApplication()` — so one key set
 * in DevTools opened the dashboard, the earnings page and the listings page.
 * The pages themselves call APIs that only return the caller's own data, so a
 * stranger saw an empty workspace rather than anyone else's; it was still the
 * only role in the app with no authentication behind it.
 *
 * It asks the server now, and the server answers from the agents table rather
 * than from anything the browser is holding.
 */
export const AgentWorkspaceGuard: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const location = useLocation();
  // Not signed in: the agent login, so an agent never lands on the customer one.
  const login = <Navigate to={`/agent/login?redirect=${encodeURIComponent(location.pathname)}`} replace />;

  return (
    <KeepOnRefusal signedOut={login}>
      <AgentAccess>{children}</AgentAccess>
    </KeepOnRefusal>
  );
};

const AgentAccess: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const session = useSession();
  const [standing, setStanding] = useState<AgentStanding | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!session) return;

    let isCurrent = true;
    fetchAgentStanding()
      .then((found) => {
        if (!isCurrent) return;
        setStanding(found);
        setError('');
      })
      .catch((cause: unknown) => {
        if (!isCurrent) return;
        setError(cause instanceof Error ? cause.message : 'Could not check your access.');
      });

    return () => {
      isCurrent = false;
    };
  }, [session]);

  if (error) {
    return (
      <Shell title="We could not check your access">
        <p className="text-xs text-slate-600 font-medium leading-relaxed">{error}</p>
        <Reload />
      </Shell>
    );
  }

  if (!standing) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div role="status" className="flex items-center gap-3 text-sm font-bold text-slate-600">
          <span className="w-5 h-5 border-2 border-amber-500 border-t-transparent rounded-full animate-spin" />
          <span>Checking your agent access…</span>
        </div>
      </div>
    );
  }

  if (standing.isRemoved) {
    return (
      <Shell title="Agent access withdrawn" tone="rose">
        <p className="text-xs text-slate-600 font-medium leading-relaxed">
          This account is no longer an active Buy N Build agent. If you think that is wrong, our
          support team can look into it.
        </p>
        <Link to="/support">
          <Button variant="outline" size="sm" className="text-xs font-bold">
            Contact support
          </Button>
        </Link>
      </Shell>
    );
  }

  // An account with no agent record, or one still waiting on approval, is told
  // which of the two it is — they lead somewhere different.
  if (!standing.isAgent || !standing.isApproved) {
    return (
      <Shell title={standing.isAgent ? 'Your application is still being reviewed' : 'Become an agent'}>
        <p className="text-xs text-slate-600 font-medium leading-relaxed">
          {standing.isAgent
            ? 'We will email you as soon as it is approved. The workspace opens then.'
            : 'The agent workspace is for approved Buy N Build agents. Applying takes a few minutes.'}
        </p>
        <Link to={standing.isAgent ? '/agent/application-status' : '/agent'}>
          <Button variant="primary" size="sm" className="text-xs font-black">
            {standing.isAgent ? 'View application status' : 'Apply to become an agent'}
          </Button>
        </Link>
      </Shell>
    );
  }

  return <>{children}</>;
};

function Shell({
  title,
  tone = 'slate',
  children,
}: {
  title: string;
  tone?: 'slate' | 'rose';
  children: React.ReactNode;
}) {
  return (
    <div
      className="min-h-screen bg-slate-50 flex items-center justify-center p-4"
      data-testid="agent-access-blocked"
    >
      <div
        className={`max-w-md w-full bg-white rounded-3xl border p-8 shadow-xl space-y-5 text-center ${
          tone === 'rose' ? 'border-rose-200' : 'border-slate-200'
        }`}
      >
        <h2 className="font-heading font-black text-2xl text-slate-900">{title}</h2>
        {children}
      </div>
    </div>
  );
}

function Reload() {
  return (
    <Button variant="outline" size="sm" onClick={() => window.location.reload()} className="text-xs font-bold">
      Try again
    </Button>
  );
}
