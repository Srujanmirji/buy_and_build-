import { useState } from 'react';
import { Link } from 'react-router';
import { savedName } from '@buybuild/contracts/trade-labels';
import { zShowInterestResult } from '@buybuild/contracts/schemas';
import { problemError } from '../../../shared/api/problem';
import { SignInDialog } from '../../../shared/components/SignInDialog';
import { placeLabel, useSelectedPlace } from '../../../shared/stores/location.store';
import { useSession } from '../../../shared/stores/session.store';
import { ServicesDialog } from './ReferenceServices';
import { apiFetch } from '../../../shared/api/api-origin';

async function sendInterest(listingCode: string, service: string, area: string) {
  const response = await apiFetch(`/v1/providers/${encodeURIComponent(listingCode)}/interest`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ service, ...(area.length >= 2 ? { area } : {}) }),
  });
  const json: unknown = await response.json().catch(() => null);
  if (!response.ok) throw problemError(response, json, 'Could not send your interest.');
  return zShowInterestResult.parse(json).interestCount;
}

/**
 * "I'm interested": the customer picks what they need and taps once. The
 * business learns that someone nearby wants the service — not who they are.
 */
export function InterestDialog({
  listingCode,
  businessName,
  services,
  interestCount = 0,
  isExample = false,
  onClose,
}: {
  listingCode: string;
  businessName: string;
  /** What the customer can pick from. Never empty: falls back to the trade. */
  services: string[];
  interestCount?: number;
  /** Dev-only example providers: nothing is sent. */
  isExample?: boolean;
  onClose: () => void;
}) {
  const session = useSession();
  const area = placeLabel(useSelectedPlace());
  const [service, setService] = useState(services[0] ?? '');
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [error, setError] = useState('');
  const [count, setCount] = useState(interestCount);
  const [signingIn, setSigningIn] = useState(false);

  const submit = () => {
    if (isExample) {
      setCount((current) => current + 1);
      setStatus('sent');
    } else if (!session) setSigningIn(true);
    else void send();
  };

  const send = async () => {
    setStatus('sending');
    setError('');
    try {
      setCount(await sendInterest(listingCode, service, area));
      setStatus('sent');
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not send your interest.');
      setStatus('error');
    }
  };

  return (
    <ServicesDialog title={`Interested in ${businessName}?`} onClose={onClose}>
      {status === 'sent' ? (
        <div className="svc-interest-done" role="status">
          <span className="svc-interest-tick" aria-hidden="true">
            ✓
          </span>
          <h3>Interest sent!</h3>
          <p>
            {businessName} can now see that someone in {area} wants{' '}
            {savedName(service).toLowerCase()}.
          </p>
          <p className="svc-interest-count">
            You’re 1 of {count} {count === 1 ? 'person' : 'people'} interested this month.
          </p>
          <div className="svc-interest-actions">
            <Link className="svc-btn svc-btn-outline" to="/account/interests" onClick={onClose}>
              See my interests
            </Link>
            <button type="button" className="svc-btn svc-btn-primary" onClick={onClose}>
              Done
            </button>
          </div>
        </div>
      ) : (
        <div className="svc-interest">
          <p className="svc-interest-lead">Tell them what you need. It takes one tap.</p>
          <fieldset>
            <legend>What do you need?</legend>
            <div className="svc-interest-chips">
              {services.map((name) => (
                <button
                  key={name}
                  type="button"
                  aria-pressed={service === name}
                  onClick={() => setService(name)}
                >
                  {savedName(name)}
                </button>
              ))}
            </div>
          </fieldset>
          {error ? (
            <p className="svc-interest-error" role="alert">
              {error}
            </p>
          ) : null}
          <button
            type="button"
            className="svc-btn svc-btn-primary svc-interest-submit"
            disabled={!service || status === 'sending'}
            onClick={submit}
          >
            {status === 'sending' ? 'Sending…' : 'Yes, I’m interested'}
          </button>
          <p className="svc-interest-note">
            {session || isExample
              ? 'Your phone number is not shared.'
              : 'You’ll sign in with your phone first. Your number is not shared.'}
          </p>
        </div>
      )}
      <SignInDialog
        isOpen={signingIn}
        onClose={() => setSigningIn(false)}
        title="Sign in to show interest"
        onSignedIn={() => {
          setSigningIn(false);
          void send();
        }}
      />
    </ServicesDialog>
  );
}
