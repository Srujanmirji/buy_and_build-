import { useEffect, useState } from 'react';
import type { ApprovedAgent } from '@buybuild/contracts/types';
import { Button } from '@buybuild/ui/Button';
import { fetchApprovedAgents, setAgentDesignation } from '../admin.api';
import { AgentReraCheckbox } from './AgentReraCheckbox';

/** Matches the server: long enough to be a reason rather than "ok". */
const MIN_REASON = 10;

const dateOf = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '';

/**
 * Approved agents, and the Buy N Build Verified Agent designation staff can
 * grant on top of approval. Every change needs a written reason, which the
 * server records in the audit log.
 */
export function VerifiedAgentDesignations() {
  const [agents, setAgents] = useState<ApprovedAgent[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    fetchApprovedAgents()
      .then(setAgents)
      .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : 'Could not load approved agents.'));
  }, []);

  return (
    <section aria-labelledby="approved-agents-heading" data-testid="approved-agents">
      <h3 id="approved-agents-heading" className="font-heading font-extrabold text-lg text-slate-900 mb-1">
        Approved agents
      </h3>
      <p className="text-xs text-slate-500 font-medium mb-3">
        Grant the Buy N Build Verified Agent badge to agents you trust beyond approval. It shows on their
        listings while their approval stands.
      </p>

      {error && (
        <p role="alert" className="text-sm font-bold text-rose-900 py-2">
          {error}
        </p>
      )}
      {agents === null && !error && (
        <p role="status" className="text-sm font-bold text-slate-500 py-6">
          Loading…
        </p>
      )}
      {agents?.length === 0 && <p className="text-sm text-slate-500 py-6">No approved agents yet.</p>}

      {agents && agents.length > 0 && (
        <ul className="space-y-3">
          {agents.map((agent) => (
            <AgentRow
              key={agent.id}
              agent={agent}
              onChanged={(next) => setAgents((current) => current?.map((a) => (a.id === next.id ? next : a)) ?? null)}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

function AgentRow({ agent, onChanged }: { agent: ApprovedAgent; onChanged: (agent: ApprovedAgent) => void }) {
  const [isOpen, setIsOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const isDesignated = agent.bnbVerifiedAt !== null;
  const name = agent.displayName || agent.applicantName || agent.referenceNumber;
  const reasonId = `designation-reason-${agent.id}`;

  const save = async () => {
    setIsSaving(true);
    setError('');
    try {
      onChanged(await setAgentDesignation(agent.id, !isDesignated, reason.trim()));
      setIsOpen(false);
      setReason('');
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : 'Could not change the designation.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <li className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-bold text-slate-900">{name}</p>
          <p className="text-xs text-slate-500">
            {agent.referenceNumber}
            {agent.primaryCity ? ` · ${agent.primaryCity}` : ''}
            {agent.reviewedAt ? ` · approved ${dateOf(agent.reviewedAt)}` : ''}
          </p>
          {isDesignated && (
            <p className="mt-1 text-xs font-semibold text-emerald-800">
              Buy N Build Verified Agent since {dateOf(agent.bnbVerifiedAt)}
              {agent.bnbVerifiedReason ? ` — “${agent.bnbVerifiedReason}”` : ''}
            </p>
          )}
          <AgentReraCheckbox
            key={`${agent.reraNumber}|${agent.reraState}|${agent.reraVerifiedAt}`}
            applicationId={agent.id}
            reraNumber={agent.reraNumber ?? null}
            reraState={agent.reraState ?? null}
            reraVerifiedAt={agent.reraVerifiedAt ?? null}
          />
        </div>
        {!isOpen && (
          <Button variant="outline" size="md" className="text-xs" onClick={() => setIsOpen(true)}>
            {isDesignated ? 'Revoke badge' : 'Grant Buy N Build Verified'}
          </Button>
        )}
      </div>

      {isOpen && (
        <div className="mt-3 space-y-2">
          <label htmlFor={reasonId} className="block text-xs font-bold text-slate-800">
            {isDesignated ? 'Why revoke it?' : 'Why does this agent earn it?'}
          </label>
          <textarea
            id={reasonId}
            rows={2}
            maxLength={500}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          {error && (
            <p role="alert" className="text-xs font-bold text-rose-900">
              {error}
            </p>
          )}
          {reason.trim().length < MIN_REASON && (
            <p id={`${reasonId}-why`} className="text-xs font-medium text-on-surface-variant">
              Write at least {MIN_REASON} characters.
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button
              variant="primary"
              size="md"
              className="text-xs"
              disabled={isSaving || reason.trim().length < MIN_REASON}
              aria-describedby={reason.trim().length < MIN_REASON ? `${reasonId}-why` : undefined}
              onClick={() => void save()}
            >
              {isSaving ? 'Saving…' : isDesignated ? 'Revoke' : 'Grant'}
            </Button>
            <Button
              variant="ghost"
              size="md"
              className="text-xs"
              disabled={isSaving}
              onClick={() => {
                setIsOpen(false);
                setError('');
              }}
            >
              Cancel
            </Button>
          </div>
        </div>
      )}
    </li>
  );
}
