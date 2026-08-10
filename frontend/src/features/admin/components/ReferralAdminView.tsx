import { useState } from 'react';
import { Button } from '@buybuild/ui/Button';
import { ReferralService } from '../../referral/referralService';
import { PAISE_PER_POINT } from '../../referral/types';
import { formatINR } from '../../../lib/formatters';

export function ReferralAdminView() {
  const [refreshKey, setRefreshKey] = useState(0);
  const refresh = () => setRefreshKey((k) => k + 1);

  const settings = ReferralService.getSettings();
  const agents = ReferralService.getAgents();
  const pendingWithdrawals = ReferralService.getWithdrawals().filter(
    (w) => w.status === 'requested',
  );

  const [thresholdDraft, setThresholdDraft] = useState(String(settings.withdrawalThresholdPoints));

  const handleSaveThreshold = () => {
    const parsed = Number(thresholdDraft);
    if (!Number.isFinite(parsed) || parsed < 0) return;
    ReferralService.setWithdrawalThreshold(Math.floor(parsed));
    refresh();
  };

  return (
    <div key={refreshKey} className="space-y-6" data-testid="referral-admin-view">
      {/* Programme settings */}
      <section className="bg-white rounded-2xl border border-slate-200 p-6">
        <h2 className="font-heading font-black text-lg text-slate-900">Programme settings</h2>

        <div className="mt-4 flex flex-wrap items-end gap-4">
          <div className="space-y-1.5">
            <label htmlFor="threshold" className="block text-xs font-bold text-slate-800">
              Withdrawal threshold (points)
            </label>
            <input
              id="threshold"
              type="number"
              min={0}
              value={thresholdDraft}
              onChange={(e) => setThresholdDraft(e.target.value)}
              className="w-40 px-4 py-2.5 rounded-xl border border-slate-300 text-sm font-medium bg-white focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
            <p className="text-[11px] text-slate-500 font-medium">
              = {formatINR(Number(thresholdDraft || 0) * PAISE_PER_POINT)}
            </p>
          </div>

          <Button
            variant="primary"
            size="sm"
            onClick={handleSaveThreshold}
            className="bg-slate-900 text-white font-black text-xs px-5 rounded-xl border-none"
          >
            Save threshold
          </Button>
        </div>

        <p className="text-[11px] text-slate-500 font-medium mt-3 leading-relaxed">
          Changing this affects future requests only. Withdrawals already requested are unaffected,
          so raising the threshold never strands an agent mid-payout.
        </p>

        <div className="mt-5 pt-5 border-t border-slate-100 flex items-center justify-between gap-4">
          <div>
            <p className="text-xs font-bold text-slate-800">Pause all withdrawals</p>
            <p className="text-[11px] text-slate-500 font-medium">
              Global kill switch. Agents keep earning points; nobody can withdraw.
            </p>
          </div>
          <Button
            variant={settings.isRedemptionPausedGlobally ? 'primary' : 'outline'}
            size="sm"
            onClick={() => {
              ReferralService.setGlobalRedemptionPaused(!settings.isRedemptionPausedGlobally);
              refresh();
            }}
            className={`text-xs font-black rounded-xl shrink-0 ${
              settings.isRedemptionPausedGlobally ? 'bg-rose-600 text-white border-none' : ''
            }`}
          >
            {settings.isRedemptionPausedGlobally ? 'Paused — resume' : 'Pause'}
          </Button>
        </div>
      </section>

      {/* Pending payouts */}
      <section className="bg-white rounded-2xl border border-slate-200 p-6">
        <h2 className="font-heading font-black text-lg text-slate-900">
          Pending payouts{' '}
          <span className="text-xs font-bold text-slate-500">({pendingWithdrawals.length})</span>
        </h2>

        {pendingWithdrawals.length === 0 ? (
          <p className="text-xs text-slate-500 font-medium mt-3">No withdrawal requests waiting.</p>
        ) : (
          <ul className="mt-3 divide-y divide-slate-100">
            {pendingWithdrawals.map((w) => (
              <li key={w.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-bold text-slate-800">
                    {w.agentCode} — {formatINR(w.points * PAISE_PER_POINT)}
                  </p>
                  <p className="text-[11px] text-slate-500 font-medium">
                    Requested {new Date(w.requestedAt).toLocaleDateString('en-IN')}
                  </p>
                </div>
                <div className="flex gap-2 shrink-0">
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => {
                      ReferralService.settleWithdrawal(w.id, 'paid');
                      refresh();
                    }}
                    className="bg-emerald-600 text-white text-xs font-black rounded-xl border-none"
                  >
                    Mark paid
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      ReferralService.settleWithdrawal(w.id, 'rejected', 'Rejected by admin');
                      refresh();
                    }}
                    className="text-xs font-black rounded-xl text-rose-700 border-rose-300"
                  >
                    Reject
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Agents */}
      <section className="bg-white rounded-2xl border border-slate-200 p-6">
        <h2 className="font-heading font-black text-lg text-slate-900">Referring agents</h2>

        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[640px]">
            <thead>
              <tr className="text-[10px] uppercase tracking-wider text-slate-400 border-b border-slate-200">
                <th className="py-2 font-black">Code</th>
                <th className="py-2 font-black">Agent</th>
                <th className="py-2 font-black">Balance</th>
                <th className="py-2 font-black">Status</th>
                <th className="py-2 font-black text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {agents.map((agent) => {
                const balance = ReferralService.getBalancePoints(agent.code);
                return (
                  <tr key={agent.code}>
                    <td className="py-3 font-black text-slate-900">{agent.code}</td>
                    <td className="py-3 font-semibold text-slate-700">{agent.agentName}</td>
                    <td
                      className={`py-3 font-black ${balance < 0 ? 'text-rose-700' : 'text-slate-900'}`}
                    >
                      {formatINR(balance * PAISE_PER_POINT)}
                    </td>
                    <td className="py-3">
                      <div className="flex flex-wrap gap-1">
                        {agent.isRemoved && (
                          <span className="text-[10px] font-black uppercase bg-rose-100 text-rose-800 px-2 py-0.5 rounded-full">
                            Removed
                          </span>
                        )}
                        {agent.isRedemptionBlocked && (
                          <span className="text-[10px] font-black uppercase bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full">
                            Redemption blocked
                          </span>
                        )}
                        {!agent.isApproved && (
                          <span className="text-[10px] font-black uppercase bg-slate-100 text-slate-700 px-2 py-0.5 rounded-full">
                            Not approved
                          </span>
                        )}
                        {agent.isApproved && !agent.isRemoved && !agent.isRedemptionBlocked && (
                          <span className="text-[10px] font-black uppercase bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full">
                            Active
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3">
                      <div className="flex gap-2 justify-end">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            ReferralService.setAgentRedemptionBlocked(
                              agent.code,
                              !agent.isRedemptionBlocked,
                            );
                            refresh();
                          }}
                          className="text-[11px] font-bold rounded-lg"
                        >
                          {agent.isRedemptionBlocked ? 'Allow redemption' : 'Stop redemption'}
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            ReferralService.setAgentRemoved(agent.code, !agent.isRemoved);
                            refresh();
                          }}
                          className="text-[11px] font-bold rounded-lg text-rose-700 border-rose-300"
                        >
                          {agent.isRemoved ? 'Reinstate' : 'Remove agent'}
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <p className="text-[11px] text-slate-500 font-medium mt-4 leading-relaxed">
          Removing an agent stops them earning and withdrawing but keeps their ledger and balance
          intact — settle anything owed with them directly. Their history is never deleted.
        </p>
      </section>
    </div>
  );
}
