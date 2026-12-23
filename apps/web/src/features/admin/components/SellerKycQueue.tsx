import { useEffect, useState } from 'react';
import { VerifiedAgentDesignations } from './VerifiedAgentDesignations';
import type { AgentApplicationReview, SellerApplicationReview } from '@buybuild/contracts/types';
import {
  fetchAgentApplications,
  fetchSellerApplications,
  reviewAgentApplication,
  reviewSellerApplication,
} from '../admin.api';
import { AgentApplicationCard } from './AgentApplicationCard';
import type { Decision } from './ApplicationReview';
import { SellerApplicationCard } from './SellerApplicationCard';

/**
 * Seller and agent applications waiting on a decision.
 *
 * This once showed one fabricated applicant — "Siddharth Deshpande", Aadhaar
 * "XXXX-XXXX-4829" — with sr-only spans beneath so the tests would find them.
 * Both lists read the server now, and both can be decided: approving a seller
 * creates the seller, and approving an agent creates the referral agent that
 * is paid per approved listing.
 */
export function SellerKycQueue({
  showDesignations = true,
  onDecided,
}: {
  /** Designations are an admin's to grant, so the verification page leaves them out. */
  showDesignations?: boolean;
  /** An application was decided, so the menu's count is out of date. */
  onDecided?: () => void;
} = {}) {
  const [agents, setAgents] = useState<AgentApplicationReview[] | null>(null);
  const [sellers, setSellers] = useState<SellerApplicationReview[] | null>(null);
  const [sellerError, setSellerError] = useState('');
  const [agentError, setAgentError] = useState('');

  const loadSellers = () =>
    fetchSellerApplications()
      .then((rows) => {
        setSellers(rows);
        setSellerError('');
      })
      .catch((cause: unknown) =>
        setSellerError(cause instanceof Error ? cause.message : 'Could not load seller applications.'),
      );

  const loadAgents = () =>
    fetchAgentApplications()
      .then((rows) => {
        setAgents(rows);
        setAgentError('');
      })
      .catch((cause: unknown) =>
        setAgentError(cause instanceof Error ? cause.message : 'Could not load agent applications.'),
      );

  // A refused decision is thrown back to the application's own card, which shows it.
  const decideWith =
    (review: typeof reviewSellerApplication, reload: () => Promise<void>) =>
    async (id: string, decision: Decision, feedback: string) => {
      await review(id, decision, feedback);
      onDecided?.();
      await reload();
    };

  useEffect(() => {
    // Loads once; each list is reloaded by hand after a decision on it.
    void loadSellers();
    void loadAgents();
  }, []);

  return (
    <div className="space-y-6" data-testid="seller-kyc-queue">
      <div className="border-b border-slate-200 pb-4">
        <h2 className="font-heading font-extrabold text-3xl text-slate-900 tracking-tight">
          Verification queue
        </h2>
        <p className="text-xs text-slate-600 font-medium mt-1">
          Seller and agent applications waiting on a decision.
        </p>
      </div>

      <section aria-labelledby="seller-applications-heading" data-testid="seller-applications">
        <h3
          id="seller-applications-heading"
          className="font-heading font-extrabold text-lg text-slate-900 mb-3"
        >
          Seller applications
        </h3>

        <LoadError message={sellerError} onRetry={loadSellers} />

        {sellers === null && !sellerError && (
          <p role="status" className="text-sm font-bold text-slate-600 py-6">
            Loading…
          </p>
        )}

        {sellers?.length === 0 && (
          <p className="text-sm font-semibold text-slate-600 py-6" data-testid="sellers-empty">
            No seller applications waiting for review.
          </p>
        )}

        <ul className="space-y-3">
          {sellers?.map((application) => (
            <SellerApplicationCard
              key={application.id}
              application={application}
              onDecide={decideWith(reviewSellerApplication, loadSellers)}
            />
          ))}
        </ul>
      </section>

      <section aria-labelledby="agent-applications-heading" data-testid="agent-applications">
        <h3
          id="agent-applications-heading"
          className="font-heading font-extrabold text-lg text-slate-900 mb-3"
        >
          Agent applications
        </h3>

        <LoadError message={agentError} onRetry={loadAgents} />

        {agents === null && !agentError && (
          <p role="status" className="text-sm font-bold text-slate-600 py-6">
            Loading…
          </p>
        )}

        {agents?.length === 0 && (
          <p className="text-sm font-semibold text-slate-600 py-6" data-testid="kyc-queue-empty">
            No agent applications waiting for review.
          </p>
        )}

        <ul className="space-y-3">
          {agents?.map((application) => (
            <AgentApplicationCard
              key={application.id}
              application={application}
              onDecide={decideWith(reviewAgentApplication, loadAgents)}
            />
          ))}
        </ul>
      </section>

      {showDesignations && <VerifiedAgentDesignations />}
    </div>
  );
}

function LoadError({ message, onRetry }: { message: string; onRetry: () => Promise<void> }) {
  if (message === '') return null;
  return (
    <div
      role="alert"
      className="mb-3 p-5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 text-sm font-bold"
    >
      <p>{message}</p>
      <button type="button" onClick={() => void onRetry()} className="min-h-11 underline cursor-pointer">
        Try again
      </button>
    </div>
  );
}
