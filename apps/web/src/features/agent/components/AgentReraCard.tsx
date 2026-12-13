import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import type { AgentApplicationStatus } from '@buybuild/contracts/types';
import { Button } from '@buybuild/ui/Button';
import { Card } from '@buybuild/ui/Card';
import { fetchMyAgentApplication, setMyAgentRera } from '../agent.api';
import { reraErrors } from '../onboarding-form';
import { TextField } from './steps/TextField';

type Load =
  | { phase: 'loading' }
  | { phase: 'error'; message: string }
  | { phase: 'ready'; application: AgentApplicationStatus | null };

const NUMBER_ID = 'agent-rera-card-number';
const STATE_ID = 'agent-rera-card-state';

const dateOf = (iso: string) =>
  new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

/**
 * An approved agent's own RERA registration: add it, change it, and see
 * whether our team has found it on the state register. Before approval it
 * goes with the application instead, so this shows only once approved.
 */
export function AgentReraCard() {
  const [load, setLoad] = useState<Load>({ phase: 'loading' });
  const [number, setNumber] = useState('');
  const [state, setState] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const [isSaved, setIsSaved] = useState(false);
  const [hasTried, setHasTried] = useState(false);
  const isCurrent = useRef(true);

  const loadApplication = useCallback(() => {
    setLoad({ phase: 'loading' });
    fetchMyAgentApplication()
      .then((application) => {
        if (!isCurrent.current) return;
        setLoad({ phase: 'ready', application });
        setNumber(application?.reraNumber ?? '');
        setState(application?.reraState ?? '');
      })
      .catch((cause: unknown) => {
        if (isCurrent.current) {
          setLoad({
            phase: 'error',
            message: cause instanceof Error ? cause.message : 'Could not load your RERA details.',
          });
        }
      });
  }, []);

  useEffect(() => {
    isCurrent.current = true;
    loadApplication();
    return () => {
      isCurrent.current = false;
    };
  }, [loadApplication]);

  if (load.phase === 'loading') {
    return (
      <div
        role="status"
        aria-label="Loading your RERA details"
        className="h-40 animate-pulse rounded-2xl bg-slate-200"
      />
    );
  }
  if (load.phase === 'error') {
    // Optional on the dashboard: a quiet message with a way back, not an alert.
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4">
        <p className="text-sm font-bold text-rose-800">{load.message}</p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="min-h-[44px] text-xs font-bold"
          onClick={loadApplication}
        >
          Try again
        </Button>
      </div>
    );
  }
  const { application } = load;
  if (application === null || application.status !== 'approved') return null;

  const fieldErrors = hasTried ? reraErrors(number, state) : {};

  const save = async (event: FormEvent) => {
    event.preventDefault();
    // Busy is aria-disabled rather than disabled, so focus stays on the button.
    if (isSaving) return;
    setHasTried(true);
    setIsSaved(false);
    const invalid = reraErrors(number, state);
    if (invalid.reraNumber || invalid.reraState) {
      // Field errors are only read out with their field, so take the user there.
      document.getElementById(invalid.reraNumber ? NUMBER_ID : STATE_ID)?.focus();
      return;
    }
    setIsSaving(true);
    setError('');
    try {
      const next = await setMyAgentRera(number, state);
      setLoad({ phase: 'ready', application: next });
      setNumber(next.reraNumber ?? '');
      setState(next.reraState ?? '');
      setIsSaved(true);
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : 'Could not save your RERA number.');
    } finally {
      setIsSaving(false);
    }
  };

  const reraNumber = application.reraNumber ?? null;
  const reraVerifiedAt = application.reraVerifiedAt ?? null;

  return (
    <Card
      className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
      data-testid="agent-rera-card"
    >
      <div className="space-y-1">
        <h3 className="font-heading text-base font-bold text-slate-900">
          {reraNumber === null ? 'Add your RERA number' : 'Your RERA registration'}
        </h3>
        {reraNumber === null ? (
          <p className="text-xs font-medium text-slate-600">
            If you are registered as an agent with your state RERA, add the number. Our team checks
            it on the state register.
          </p>
        ) : (
          <p className="text-xs font-medium text-slate-700">
            <span className="font-bold text-slate-900 [overflow-wrap:anywhere]">{reraNumber}</span>
            {application.reraState ? ` (${application.reraState})` : ''} ·{' '}
            {reraVerifiedAt === null ? (
              <span className="font-bold text-amber-800">not yet checked by our team</span>
            ) : (
              <span className="font-bold text-emerald-800">
                verified on the state register, {dateOf(reraVerifiedAt)}
              </span>
            )}
          </p>
        )}
      </div>

      <form onSubmit={(event) => void save(event)} noValidate className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <TextField
            id={NUMBER_ID}
            label="RERA registration number"
            hint={
              reraNumber === null
                ? undefined
                : 'Changing the number or state means our team checks it again.'
            }
            error={fieldErrors.reraNumber}
            autoCapitalize="characters"
            maxLength={60}
            // Read-only while saving, so an edit cannot be overwritten by the earlier save's answer.
            readOnly={isSaving}
            value={number}
            onChange={(value) => {
              setNumber(value);
              setIsSaved(false);
            }}
          />
          <TextField
            id={STATE_ID}
            label="RERA state"
            autoComplete="address-level1"
            maxLength={60}
            readOnly={isSaving}
            value={state}
            error={fieldErrors.reraState}
            onChange={(value) => {
              setState(value);
              setIsSaved(false);
            }}
          />
        </div>
        {error && (
          <p
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-bold text-rose-800"
          >
            {error}
          </p>
        )}
        {isSaved && (
          <p role="status" className="text-xs font-bold text-emerald-800">
            Saved.
          </p>
        )}
        <Button
          type="submit"
          variant="primary"
          size="sm"
          aria-disabled={isSaving || undefined}
          className="min-h-[44px] text-xs font-black aria-disabled:opacity-60"
        >
          {isSaving ? 'Saving…' : 'Save RERA number'}
        </Button>
      </form>
    </Card>
  );
}
