import { useState } from 'react';
import { verifyAgentRera } from '../admin.api';

interface AgentReraCheckboxProps {
  applicationId: string;
  reraNumber: string | null;
  reraState: string | null;
  reraVerifiedAt: string | null;
}

/**
 * "Found on the state register" for an agent's own RERA number. Ticks only
 * once the server agrees, so a refusal leaves it as it was; the number and
 * state sent are the ones shown, so a registration the agent changed meanwhile
 * is refused, not verified. Callers key it on the registration, so fresh data
 * from the list starts it again instead of keeping an old tick.
 */
export function AgentReraCheckbox({
  applicationId,
  reraNumber,
  reraState,
  reraVerifiedAt,
}: AgentReraCheckboxProps) {
  const [isVerified, setIsVerified] = useState(reraVerifiedAt !== null);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState('');

  const change = async (next: boolean) => {
    // Busy is aria-disabled rather than disabled, so a keyboard user keeps focus.
    if (reraNumber === null || isBusy) return;
    setIsBusy(true);
    setError('');
    try {
      const rera = await verifyAgentRera(applicationId, next, reraNumber, reraState);
      setIsVerified(rera.reraVerifiedAt !== null);
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : 'Could not change the RERA check.');
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <div className="mt-2">
      <label className="flex min-h-[44px] items-center gap-2 text-xs font-bold text-slate-800">
        <input
          type="checkbox"
          className="h-5 w-5 shrink-0 aria-disabled:opacity-50"
          checked={isVerified}
          disabled={reraNumber === null}
          aria-disabled={isBusy || undefined}
          onChange={(event) => void change(event.target.checked)}
        />
        {reraNumber === null
          ? 'No RERA number given, so not checked on the state register'
          : `RERA ${reraNumber} (${reraState ?? 'state not given'}) checked on the state register`}
      </label>
      {error && (
        <p role="alert" className="text-xs font-bold text-rose-900">
          {error}
        </p>
      )}
    </div>
  );
}
