import { useState } from 'react';
import { normaliseCode } from '../../../lib/formatters';
import { checkReferralCode } from '../referral.api';
import { MarketplaceIcon } from '../../home/components/MarketplaceIcon';

interface ReferralCodeInputProps {
  value: string;
  onChange: (code: string) => void;
  /** The poster's own code, when they are an agent — used to block self-referral. */
  ownAgentCode?: string;
}

type CheckState =
  | { kind: 'idle' }
  | { kind: 'checking' }
  | { kind: 'valid'; agentName: string }
  | { kind: 'invalid'; message: string };

/** What the server's refusal means, in words a seller can act on. */
const REFUSAL: Record<string, string> = {
  unknown_code: 'We do not recognise that referral code.',
  removed: 'We do not recognise that referral code.',
  not_approved: 'That agent is not yet approved to refer.',
};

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

  /**
   * Asks the server. This used to check a localStorage list of agents, so a
   * real agent's code was rejected as invalid the moment a seller typed it.
   *
   * Self-referral is still checked here first — the answer is known without a
   * round trip, and the database refuses it again when the award is attempted.
   */
  const validate = async (raw: string) => {
    const code = normaliseCode(raw);
    if (!code) {
      setCheck({ kind: 'idle' });
      return;
    }

    if (ownAgentCode && normaliseCode(ownAgentCode) === code) {
      setCheck({ kind: 'invalid', message: 'You cannot use your own referral code.' });
      return;
    }

    setCheck({ kind: 'checking' });
    try {
      const result = await checkReferralCode(code);
      setCheck(
        result.isUsable && result.agentName
          ? { kind: 'valid', agentName: result.agentName }
          : {
              kind: 'invalid',
              message: REFUSAL[result.reason ?? ''] ?? 'We could not use that referral code.',
            },
      );
    } catch {
      // A failed check must not read as a bad code. The listing can still be
      // posted; the server decides the award either way.
      setCheck({ kind: 'idle' });
    }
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
        onBlur={(event) => void validate(event.target.value)}
        placeholder="e.g. BNB-RAJ-8412"
        autoComplete="off"
        aria-describedby="referral-code-help"
        className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm bg-white font-medium uppercase focus:outline-none focus:ring-2 focus:ring-amber-500"
      />

      {check.kind === 'checking' && (
        <p role="status" className="text-[11px] font-bold text-slate-500">
          Checking…
        </p>
      )}

      {check.kind === 'valid' && (
        <p role="status" className="text-xs font-bold text-emerald-700">
          <MarketplaceIcon name="check" className="inline h-3.5 w-3.5 align-text-bottom" /> Referred
          by {check.agentName}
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
