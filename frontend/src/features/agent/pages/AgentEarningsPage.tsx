import { useEffect, useState } from 'react';
import { Button } from '@buybuild/ui/Button';
import { AgentWorkspaceShell } from '../components/layout/AgentWorkspaceShell';
import { ReferralService } from '../../referral/referralService';
import { DEMO_AGENT_CODE } from '../../referral/referralFixtures';
import { PAISE_PER_POINT, POINTS_PER_APPROVED_LISTING } from '../../referral/types';
import type { WithdrawalRejection } from '../../referral/types';
import { formatINR } from '../../../lib/formatters';

const REJECTION_COPY: Record<WithdrawalRejection, string> = {
  unknown_code: 'We could not find your referral account. Contact support.',
  agent_removed:
    'Your agent account has been removed from the referral programme. Your balance is preserved — contact support to settle it.',
  redemption_blocked:
    'Withdrawals are paused on your account by Buy N Build. You are still earning points. Contact support for details.',
  redemption_paused: 'Withdrawals are temporarily paused across the platform. Please try later.',
  below_threshold: '', // rendered with numbers instead
};

export function AgentEarningsPage() {
  const agentCode = DEMO_AGENT_CODE;
  const [refreshKey, setRefreshKey] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    document.title = 'Referral Earnings — Buy N Build';
  }, []);

  const balancePoints = ReferralService.getBalancePoints(agentCode);
  const lifetimePoints = ReferralService.getLifetimeEarnedPoints(agentCode);
  const threshold = ReferralService.getSettings().withdrawalThresholdPoints;
  const ledger = [...ReferralService.getLedger(agentCode)].reverse();
  const withdrawals = [...ReferralService.getWithdrawals(agentCode)].reverse();
  const gate = ReferralService.canWithdraw(agentCode);

  const progressPct =
    threshold > 0 ? Math.min(100, Math.round((Math.max(0, balancePoints) / threshold) * 100)) : 100;

  const handleWithdraw = () => {
    const result = ReferralService.requestWithdrawal(agentCode);
    setNotice(
      result.ok
        ? `Withdrawal of ${formatINR(result.request.points * PAISE_PER_POINT)} requested. Buy N Build will process it to your registered bank account.`
        : result.reason === 'below_threshold'
          ? `You need ${formatINR((result.thresholdPoints - result.balancePoints) * PAISE_PER_POINT)} more before you can withdraw.`
          : REJECTION_COPY[result.reason],
    );
    setRefreshKey((k) => k + 1);
  };

  const handleCopy = () => {
    void navigator.clipboard?.writeText(agentCode);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  return (
    <AgentWorkspaceShell title="Referral Earnings" showAddPropertyButton={false}>
      <div key={refreshKey} className="space-y-6" data-testid="agent-earnings-page">
        {/* Referral code */}
        <section className="bg-slate-900 text-white rounded-2xl p-6 border border-slate-800">
          <p className="text-[10px] font-black uppercase tracking-wider text-amber-400">
            Your referral code
          </p>
          <div className="flex flex-wrap items-center gap-3 mt-2">
            <span
              data-testid="agent-referral-code"
              className="font-heading font-black text-2xl tracking-wide"
            >
              {agentCode}
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={handleCopy}
              className="text-xs font-bold border-slate-600 text-slate-200 hover:bg-slate-800"
            >
              {copied ? '✓ Copied' : 'Copy code'}
            </Button>
          </div>
          <p className="text-xs text-slate-400 mt-3 max-w-2xl leading-relaxed">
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

        {/* Balance */}
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">
              Available balance
            </p>
            <p
              data-testid="balance-amount"
              className={`font-heading font-black text-3xl mt-1 ${
                balancePoints < 0 ? 'text-rose-700' : 'text-slate-900'
              }`}
            >
              {formatINR(balancePoints * PAISE_PER_POINT)}
            </p>
            <p className="text-xs text-slate-500 font-semibold mt-1">{balancePoints} points</p>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">
              Lifetime earned
            </p>
            <p className="font-heading font-black text-3xl text-slate-900 mt-1">
              {formatINR(lifetimePoints * PAISE_PER_POINT)}
            </p>
            <p className="text-xs text-slate-500 font-semibold mt-1">
              {lifetimePoints / POINTS_PER_APPROVED_LISTING} approved listings
            </p>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">
              Withdrawal threshold
            </p>
            <p className="font-heading font-black text-3xl text-slate-900 mt-1">
              {formatINR(threshold * PAISE_PER_POINT)}
            </p>
            <div className="mt-2 h-2 bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-amber-500 rounded-full transition-all"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        </section>

        {/* Withdraw */}
        <section className="bg-white rounded-2xl border border-slate-200 p-6">
          <h2 className="font-heading font-black text-lg text-slate-900">Withdraw</h2>
          {gate.ok ? (
            <p className="text-xs text-slate-600 font-medium mt-1">
              You can withdraw {formatINR(balancePoints * PAISE_PER_POINT)} to your registered bank
              account.
            </p>
          ) : (
            <p className="text-xs text-slate-600 font-medium mt-1">
              {gate.reason === 'below_threshold'
                ? `Earn ${formatINR((gate.thresholdPoints - gate.balancePoints) * PAISE_PER_POINT)} more to unlock withdrawals.`
                : REJECTION_COPY[gate.reason]}
            </p>
          )}
          <Button
            variant="primary"
            size="md"
            disabled={!gate.ok}
            onClick={handleWithdraw}
            className="mt-4 bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-xs px-6 rounded-xl border-none"
          >
            Request withdrawal
          </Button>
        </section>

        {/* Ledger */}
        <section className="bg-white rounded-2xl border border-slate-200 p-6">
          <h2 className="font-heading font-black text-lg text-slate-900">Points history</h2>
          {ledger.length === 0 ? (
            <p className="text-xs text-slate-500 font-medium mt-3">
              No activity yet. Share your code to start earning.
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-slate-100">
              {ledger.map((entry) => (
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

        {/* Withdrawals */}
        {withdrawals.length > 0 && (
          <section className="bg-white rounded-2xl border border-slate-200 p-6">
            <h2 className="font-heading font-black text-lg text-slate-900">Withdrawal requests</h2>
            <ul className="mt-3 divide-y divide-slate-100">
              {withdrawals.map((w) => (
                <li key={w.id} className="py-3 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-xs font-bold text-slate-800">
                      {formatINR(w.points * PAISE_PER_POINT)}
                    </p>
                    <p className="text-[11px] text-slate-500 font-medium">
                      {new Date(w.requestedAt).toLocaleDateString('en-IN')}
                      {w.note ? ` — ${w.note}` : ''}
                    </p>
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
