import { useState } from 'react';
import { ReferralService, normaliseCode } from '../referralService';

interface ReferralCodeInputProps {
  value: string;
  onChange: (code: string) => void;
  /** The poster's own code, when they are an agent — used to block self-referral. */
  ownAgentCode?: string;
}

type CheckState =
  { kind: 'idle' } | { kind: 'valid'; agentName: string } | { kind: 'invalid'; message: string };

/**
 * Optional referral code captured while posting a listing.
 *
 * Nothing is credited here — the code is recorded on the listing, and the
 * agent is paid when moderation approves it. Every approved listing quoting a
 * valid code pays, whoever posted it.
 *
 * Validating on entry saves the poster from a silent typo that would quietly
 * cost their referrer ₹400.
 */
export function ReferralCodeInput({ value, onChange, ownAgentCode }: ReferralCodeInputProps) {
  const [check, setCheck] = useState<CheckState>({ kind: 'idle' });

  const validate = (raw: string) => {
    const code = normaliseCode(raw);
    if (!code) {
      setCheck({ kind: 'idle' });
      return;
    }

    if (ownAgentCode && normaliseCode(ownAgentCode) === code) {
      setCheck({ kind: 'invalid', message: 'You cannot use your own referral code.' });
      return;
    }

    const agent = ReferralService.findAgent(code);
    if (!agent || agent.isRemoved) {
      setCheck({ kind: 'invalid', message: 'We do not recognise that referral code.' });
      return;
    }
    if (!agent.isApproved) {
      setCheck({ kind: 'invalid', message: 'That agent is not yet approved to refer.' });
      return;
    }

    setCheck({ kind: 'valid', agentName: agent.agentName });
  };

  return (
    <div className="space-y-1.5" data-testid="referral-code-input">
      <label htmlFor="referral-code" className="block text-xs font-bold text-slate-800">
        Referral code <span className="font-medium text-slate-500">(optional)</span>
      </label>

      <input
        id="referral-code"
        type="text"
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
          setCheck({ kind: 'idle' });
        }}
        onBlur={(event) => validate(event.target.value)}
        placeholder="e.g. BNB-RAJ-8412"
        autoComplete="off"
        aria-describedby="referral-code-help"
        className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm bg-white font-medium uppercase focus:outline-none focus:ring-2 focus:ring-amber-500"
      />

      {check.kind === 'valid' && (
        <p role="status" className="text-xs font-bold text-emerald-700">
          ✓ Referred by {check.agentName}
        </p>
      )}

      {check.kind === 'invalid' && (
        <p role="alert" className="text-xs font-bold text-rose-700">
          {check.message}
        </p>
      )}

      <p id="referral-code-help" className="text-xs text-slate-500 font-medium leading-relaxed">
        Got a code from a Buy N Build agent? Enter it here. They are rewarded once this listing is
        approved — it costs you nothing.
      </p>
    </div>
  );
}
