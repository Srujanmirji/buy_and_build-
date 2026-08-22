import { useEffect, useState } from 'react';
import type { KycApplication, SellerApplicationReview } from '@buybuild/contracts/types';
import { fetchKycQueue, fetchSellerApplications, reviewSellerApplication } from '../admin.client';
import { SellerApplicationCard } from './SellerApplicationCard';

/**
 * Agent applications waiting on a decision.
 *
 * This showed one fabricated seller — "Siddharth Deshpande", Aadhaar
 * "XXXX-XXXX-4829" — with sr-only spans beneath so the tests would find them.
 * It took a `submissions` prop and ignored it.
 *
 * It reads identity.agent_applications now, which is empty: the KYC wizard
 * still saves to the browser rather than the server. An empty queue is the
 * true answer, and it is a more useful one than an invented backlog of 84 —
 * a permanent badge on a queue nobody can clear teaches an admin to ignore it.
 *
 * The elaborate document-review interface that used to sit here is not
 * reproduced. It reviewed nothing, and the real one should be designed against
 * real applications and a decided review flow.
 *
 * Seller applications sit alongside them and can be decided, because those do
 * reach the server. What approving one grants is deliberately nothing yet —
 * anyone signed in can already list, so there is no gate for it to open. That
 * is a product decision, not something to invent here.
 */
export function SellerKycQueue() {
  const [applications, setApplications] = useState<KycApplication[] | null>(null);
  const [sellers, setSellers] = useState<SellerApplicationReview[] | null>(null);
  const [error, setError] = useState('');

  const loadSellers = () =>
    fetchSellerApplications()
      .then(setSellers)
      .catch((cause: unknown) =>
        setError(cause instanceof Error ? cause.message : 'Could not load seller applications.'),
      );

  const decide = async (
    id: string,
    decision: 'approved' | 'rejected' | 'more_info_required',
    feedback: string,
  ) => {
    setError('');
    try {
      await reviewSellerApplication(id, decision, feedback);
      await loadSellers();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not record that decision.');
    }
  };

  useEffect(() => {
    void loadSellers();
    // Loads once; loadSellers is called again by hand after each decision.
  }, []);

  useEffect(() => {
    let isCurrent = true;
    fetchKycQueue()
      .then((found) => {
        if (!isCurrent) return;
        setApplications(found);
        setError('');
      })
      .catch((cause: unknown) => {
        if (!isCurrent) return;
        setError(cause instanceof Error ? cause.message : 'Could not load the queue.');
      });

    return () => {
      isCurrent = false;
    };
  }, []);

  return (
    <div className="space-y-6" data-testid="seller-kyc-queue">
      <div className="border-b border-slate-200 pb-4">
        <h2 className="font-heading font-extrabold text-3xl text-slate-900 tracking-tight">
          Verification queue
        </h2>
        <p className="text-xs text-slate-500 font-medium mt-1">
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

        {sellers === null && (
          <p role="status" className="text-sm font-bold text-slate-500 py-6">
            Loading…
          </p>
        )}

        {sellers?.length === 0 && (
          <p className="text-sm font-semibold text-slate-500 py-6" data-testid="sellers-empty">
            No seller applications yet.
          </p>
        )}

        <ul className="space-y-3">
          {sellers?.map((application) => (
            <SellerApplicationCard
              key={application.id}
              application={application}
              onDecide={decide}
            />
          ))}
        </ul>
      </section>

      <h3 className="font-heading font-extrabold text-lg text-slate-900 pt-2">
        Agent applications
      </h3>

      {error && (
        <div
          role="alert"
          data-testid="kyc-queue-error"
          className="p-5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 text-sm font-bold"
        >
          {error}
        </div>
      )}

      {!error && applications === null && (
        <p role="status" className="py-16 text-center text-sm font-bold text-slate-500">
          Loading the queue…
        </p>
      )}

      {applications?.length === 0 && (
        <div className="py-16 text-center" data-testid="kyc-queue-empty">
          <p className="text-sm font-bold text-slate-700">Nothing waiting for review.</p>
          <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto leading-relaxed">
            Applications appear here once the agent sign-up wizard saves to the server. It still
            saves to the applicant&apos;s own browser, so nothing reaches this queue yet.
          </p>
        </div>
      )}

      {applications && applications.length > 0 && (
        <ul className="space-y-3">
          {applications.map((application) => (
            <li
              key={application.id}
              className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-wrap items-start justify-between gap-4"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                    {application.referenceNumber}
                  </span>
                  <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-100 text-amber-900">
                    {application.status.replace(/_/g, ' ')}
                  </span>
                </div>
                <p className="font-heading font-black text-base text-slate-900 mt-2">
                  {application.applicantName ?? 'Name not given'}
                </p>
                <p className="text-xs text-slate-600 font-semibold mt-1">
                  {application.applicantPhone}
                  {application.primaryCity ? ` · ${application.primaryCity}` : ''}
                  {application.agentType ? ` · ${application.agentType.replace(/_/g, ' ')}` : ''}
                </p>
                <p className="text-xs text-slate-500 font-medium mt-1">
                  {/* Last four only — the full number never leaves the server. */}
                  {application.panLast4 ? `PAN ending ${application.panLast4}` : 'No PAN given'}
                  {application.submittedAt
                    ? ` · submitted ${new Date(application.submittedAt).toLocaleDateString('en-IN')}`
                    : ''}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
