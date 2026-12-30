import { useCallback, useEffect, useState } from 'react';
import { Button } from '@buybuild/ui/Button';
import type { ReferralSummary } from '@buybuild/contracts/types';
import { AgentWorkspaceShell } from '../components/layout/AgentWorkspaceShell';
import { fetchReferralSummary, requestWithdrawal } from '../../../shared/api/referral.api';
import { PAISE_PER_POINT, POINTS_PER_APPROVED_LISTING } from '../../../shared/types/referral';
import { formatINR } from '@buybuild/utils/formatters';
import { MarketplaceIcon } from '../../../shared/components/MarketplaceIcon';
import { PayoutAccountCard } from '../components/PayoutAccountCard';

/**
 * Everything on this page is read from the server.
 *
 * It previously computed the balance from a localStorage ledger, which meant an
 * agent could set their own balance in DevTools and then request a withdrawal
 * against it. Balance, threshold and eligibility are now the database's answer;
 * this file only renders it.
 */
type BlockedReason = NonNullable<ReferralSummary['withdrawalBlockedReason']>;

const BLOCKED_COPY: Record<BlockedReason, string> = {
  agent_removed:
    'Your agent account has been removed from the referral programme. Your balance is preserved — contact support to settle it.',
  redemption_blocked:
    'Withdrawals are paused on your account by Buy N Build. You are still earning points. Contact support for details.',
  redemption_paused: 'Withdrawals are temporarily paused across the platform. Please try later.',
  no_payout_account: 'Add the bank account you want to be paid to, below, before withdrawing.',
  below_threshold: '',
};

export function AgentEarningsPage() {
  const [summary, setSummary] = useState<ReferralSummary | null>(null);
  const [loadError, setLoadError] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [isWorking, setIsWorking] = useState(false);
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    try {
      setSummary(await fetchReferralSummary());
      setLoadError('');
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Could not load your earnings.');
    }
  }, []);

  useEffect(() => {
    document.title = 'Referral Earnings — Buy N Build';
    void load();
  }, [load]);

  const handleWithdraw = async () => {
    setIsWorking(true);
    setNotice(null);
    try {
      const request = await requestWithdrawal();
      setNotice(
        `Withdrawal of ${formatINR(request.points * PAISE_PER_POINT)} requested. Buy N Build will process it to your registered bank account.`,
      );
      // Re-read rather than adjusting locally: the ledger is the source of
      // truth, and guessing the new balance here is how the two drift apart.
      await load();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Could not request your withdrawal.');
    } finally {
      setIsWorking(false);
    }
  };

  const handleCopy = () => {
    if (!summary) return;
    void navigator.clipboard?.writeText(summary.agentCode);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  if (loadError) {
    return (
      <AgentWorkspaceShell title="Referral Earnings" showAddPropertyButton={false}>
        <div
          role="alert"
          className="p-5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 text-sm font-bold"
          data-testid="earnings-error"
        >
          {loadError}
          <Button variant="outline" size="sm" onClick={() => void load()} className="ml-3 text-xs">
            Try again
          </Button>
        </div>
      </AgentWorkspaceShell>
    );
  }

  if (!summary) {
    return (
      <AgentWorkspaceShell title="Referral Earnings" showAddPropertyButton={false}>
        <div role="status" className="py-16 text-center text-sm font-bold text-slate-500">
          Loading your earnings…
        </div>
      </AgentWorkspaceShell>
    );
  }

  const progressPct =
    summary.withdrawalThresholdPoints > 0
      ? Math.min(
          100,
          Math.round(
            (Math.max(0, summary.balancePoints) / summary.withdrawalThresholdPoints) * 100,
          ),
        )
      : 100;

  const shortfall = summary.withdrawalThresholdPoints - summary.balancePoints;

  return (
    <AgentWorkspaceShell title="Referral Earnings" showAddPropertyButton={false}>
      <div className="space-y-6" data-testid="agent-earnings-page">
        <section className="bg-slate-900 text-white rounded-2xl p-6 border border-slate-800">
          <p className="text-[10px] font-black uppercase tracking-wider text-amber-400 dark:text-amber-300">
            Your referral code
          </p>
          <div className="flex flex-wrap items-center gap-3 mt-2">
            <span
              data-testid="agent-referral-code"
              className="font-heading font-black text-2xl tracking-wide"
            >
              {summary.agentCode}
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={handleCopy}
              className="text-xs font-bold border-slate-600 text-slate-200 hover:bg-slate-800"
            >
              {copied ? (
                <>
                  <MarketplaceIcon name="check" className="mr-1 h-3.5 w-3.5" />
                  Copied
                </>
              ) : (
                'Copy code'
              )}
            </Button>
          </div>
          <p className="text-xs text-slate-400 dark:text-slate-300 mt-3 max-w-2xl leading-relaxed">
            Share this with anyone listing a property or service. They enter it while posting, and
            you earn{' '}
            <strong className="text-white">
              {POINTS_PER_APPROVED_LISTING} points (
              {formatINR(POINTS_PER_APPROVED_LISTING * PAISE_PER_POINT)})
            </strong>{' '}
            for every listing of theirs we approve — per listing, not per person. Your own listings
            do not earn, and points are credited on approval rather than submission.
          </p>
        </section>

        {notice && (
          <div
            role="status"
            className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-bold"
          >
            {notice}
          </div>
        )}

        <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">
              Available balance
            </p>
            <p
              data-testid="balance-amount"
              className="font-heading font-black text-3xl mt-1 text-slate-900"
            >
              {formatINR(summary.balancePoints * PAISE_PER_POINT)}
            </p>
            <p className="text-xs text-slate-500 font-semibold mt-1">
              {summary.balancePoints} points
            </p>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">
              Lifetime earned
            </p>
            <p className="font-heading font-black text-3xl text-slate-900 mt-1">
              {formatINR(summary.lifetimeEarnedPoints * PAISE_PER_POINT)}
            </p>
            <p className="text-xs text-slate-500 font-semibold mt-1">
              {summary.approvedListings} approved listings
            </p>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">
              Withdrawal threshold
            </p>
            <p className="font-heading font-black text-3xl text-slate-900 mt-1">
              {formatINR(summary.withdrawalThresholdPoints * PAISE_PER_POINT)}
            </p>
            <div className="mt-2 h-2 bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-amber-500 rounded-full transition-[width]"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        </section>

        <section className="bg-white rounded-2xl border border-slate-200 p-6">
          <h2 className="font-heading font-black text-lg text-slate-900">Withdraw</h2>
          <p className="text-xs text-slate-600 font-medium mt-1">
            {summary.canWithdraw
              ? `You can withdraw ${formatINR(summary.balancePoints * PAISE_PER_POINT)} to your registered bank account.`
              : summary.withdrawalBlockedReason === 'below_threshold'
                ? `Earn ${formatINR(shortfall * PAISE_PER_POINT)} more to unlock withdrawals.`
                : (summary.withdrawalBlockedReason &&
                    BLOCKED_COPY[summary.withdrawalBlockedReason]) ||
                  'Withdrawals are unavailable right now.'}
          </p>
          <Button
            variant="primary"
            size="md"
            disabled={!summary.canWithdraw || isWorking}
            isLoading={isWorking}
            onClick={() => void handleWithdraw()}
            className="mt-4 bg-amber-500 hover:bg-amber-600 text-brand-ink font-black text-xs px-6 rounded-xl border-none"
          >
            Request withdrawal
          </Button>
          <PayoutAccountCard onSaved={() => void load()} />
        </section>

        <section className="bg-white rounded-2xl border border-slate-200 p-6">
          <h2 className="font-heading font-black text-lg text-slate-900">Points history</h2>
          {summary.ledger.length === 0 ? (
            <p className="text-xs text-slate-500 font-medium mt-3">
              No activity yet. Share your code to start earning.
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-slate-100">
              {summary.ledger.map((entry) => (
                <li key={entry.id} className="py-3 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-800">{entry.note}</p>
                    <p className="text-[11px] text-slate-500 font-medium">
                      {new Date(entry.createdAt).toLocaleDateString('en-IN')}
                    </p>
                  </div>
                  <span
                    className={`text-xs font-black shrink-0 ${
                      entry.points >= 0 ? 'text-emerald-700' : 'text-rose-700'
                    }`}
                  >
                    {entry.points >= 0 ? '+' : '−'}
                    {formatINR(Math.abs(entry.points) * PAISE_PER_POINT)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        {summary.withdrawals.length > 0 && (
          <section className="bg-white rounded-2xl border border-slate-200 p-6">
            <h2 className="font-heading font-black text-lg text-slate-900">Withdrawal requests</h2>
            <ul className="mt-3 divide-y divide-slate-100">
              {summary.withdrawals.map((w) => (
                <li key={w.id} className="py-3 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-xs font-bold text-slate-800">
                      {formatINR(w.points * PAISE_PER_POINT)}
                    </p>
                    <p className="text-[11px] text-slate-500 font-medium">
                      {new Date(w.requestedAt).toLocaleDateString('en-IN')}
                      {w.note ? ` — ${w.note}` : ''}
                    </p>
                    {w.transferReference && (
                      <p className="text-[11px] text-slate-600 font-medium">
                        Bank reference (UTR):{' '}
                        <span className="font-bold">{w.transferReference}</span>
                      </p>
                    )}
                  </div>
                  <span
                    className={`text-[10px] font-black uppercase px-2 py-1 rounded-full shrink-0 ${
                      w.status === 'paid'
                        ? 'bg-emerald-100 text-emerald-800'
                        : w.status === 'rejected'
                          ? 'bg-rose-100 text-rose-800'
                          : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {w.status}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </AgentWorkspaceShell>
  );
}

// Route module: the framework renders the default export for this path.
export default AgentEarningsPage;
