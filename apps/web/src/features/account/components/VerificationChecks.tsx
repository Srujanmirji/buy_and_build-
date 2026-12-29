import { type FormEvent, useEffect, useId, useRef, useState } from 'react';
import type {
  ProviderCheckKind,
  ProviderVerificationCheck,
  ProviderVerificationChecks,
} from '@buybuild/contracts/types';
import {
  CHECK_FILE_TYPES,
  CHECK_MAX_BYTES,
  CHECK_TEXT,
  checkFileHref,
  myChecks,
  sendCheck,
} from '../../../shared/api/provider-checks.api';

const STATUS: Record<ProviderVerificationCheck['status'] | 'none', string> = {
  none: 'Not sent',
  pending: 'With our team',
  approved: 'Approved',
  rejected: 'Needs a new file',
};

/**
 * Headers carry Latin-1 only, and every number we ask for is letters and
 * digits. A dash pasted from a PDF is made plain; anything else is refused
 * here, where we can say why, rather than by the browser.
 */
const DASHES = /[\u2010-\u2015\u2212]/g;
const PLAIN_REFERENCE = /^[A-Za-z0-9][A-Za-z0-9/. -]*$/;

const megabytes = (bytes: number) => Number((bytes / 1024 / 1024).toFixed(1));

/** "A, B and C", for the rule the badge follows. */
const listed = (parts: string[]) =>
  parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`;

interface VerificationChecksProps {
  providerId: string;
  /** The badge as the server now has it, so the page header can follow. */
  onBadgeChange: (isVerified: boolean) => void;
}

/**
 * The evidence behind the Verified badge. The owner sends one file per check;
 * our team approves each, and the badge follows the approved ones. Nothing
 * here decides the badge: the server works it out and we show what it says.
 */
export function VerificationChecks({ providerId, onBadgeChange }: VerificationChecksProps) {
  const [summary, setSummary] = useState<ProviderVerificationChecks | null>(null);
  const [failed, setFailed] = useState('');
  const [attempt, setAttempt] = useState(0);
  // Each send's reload is numbered; only the newest may land, so an older one can't undo a newer send.
  const latestReload = useRef(0);

  useEffect(() => {
    let isCurrent = true;
    setFailed('');
    myChecks(providerId)
      .then((next) => isCurrent && setSummary(next))
      .catch((cause: unknown) => {
        if (isCurrent)
          setFailed(cause instanceof Error ? cause.message : 'Could not load your checks.');
      });
    return () => {
      isCurrent = false;
    };
  }, [providerId, attempt]);

  /** A file went in: show it at once, then load again for the badge it may have changed. */
  const sent = (saved: ProviderVerificationCheck) => {
    setSummary((now) =>
      now ? { ...now, checks: [...now.checks.filter((c) => c.kind !== saved.kind), saved] } : now,
    );
    const reload = ++latestReload.current;
    myChecks(providerId)
      .then((next) => {
        if (reload !== latestReload.current) return;
        setSummary(next);
        onBadgeChange(next.isVerified);
      })
      // The upload worked and is shown; only the badge waits, until the next visit.
      .catch(() => undefined);
  };

  const rule = summary
    ? listed([
        'your PAN card',
        'your GSTIN or trade licence',
        ...(summary.kinds.includes('coa') ? ['your Council of Architecture registration'] : []),
      ])
    : '';

  return (
    <section className="biz-card biz-checks" aria-labelledby="checks-heading">
      <h3 id="checks-heading">Get verified</h3>
      {failed ? (
        <div className="biz-checks-failed">
          <p role="alert">{failed}</p>
          <button
            type="button"
            className="svc-btn svc-btn-outline !min-h-11"
            onClick={() => setAttempt((count) => count + 1)}
          >
            Try again
          </button>
        </div>
      ) : summary === null ? (
        <div className="biz-checks-loading" role="status" aria-label="Loading your checks">
          <span />
          <span />
          <span />
        </div>
      ) : (
        <>
          <p className="biz-checks-intro">
            {summary.isVerified ? (
              <>
                <strong>Verified.</strong> The badge shows on your listing.
              </>
            ) : (
              <>
                The Verified badge shows once our team approves {rule}. Only you and our team can
                open these files.
              </>
            )}
          </p>
          <ul className="biz-check-list">
            {summary.kinds.map((kind) => (
              <CheckRow
                key={kind}
                providerId={providerId}
                kind={kind}
                check={summary.checks.find((c) => c.kind === kind) ?? null}
                onSent={sent}
              />
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

function CheckRow({
  providerId,
  kind,
  check,
  onSent,
}: {
  providerId: string;
  kind: ProviderCheckKind;
  check: ProviderVerificationCheck | null;
  onSent: (saved: ProviderVerificationCheck) => void;
}) {
  const id = useId();
  const text = CHECK_TEXT[kind];
  // Nothing sent, or sent back: the form is what the owner needs. Otherwise it waits behind a button.
  const [isOpen, setIsOpen] = useState(check === null || check.status === 'rejected');
  const [isBusy, setIsBusy] = useState(false);
  const [failure, setFailure] = useState('');
  const [done, setDone] = useState('');
  // Where focus goes once the control that had it is gone.
  const [focusOn, setFocusOn] = useState<'reference' | 'toggle' | 'done' | null>(null);
  const referenceRef = useRef<HTMLInputElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const doneRef = useRef<HTMLParagraphElement>(null);
  const status = check?.status ?? 'none';

  useEffect(() => {
    if (!focusOn) return;
    ({ reference: referenceRef, toggle: toggleRef, done: doneRef })[focusOn].current?.focus();
    setFocusOn(null);
  }, [focusOn]);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const fields = event.currentTarget.elements;
    const file = (fields.namedItem('file') as HTMLInputElement).files?.[0];
    const reference = (fields.namedItem('reference') as HTMLInputElement).value
      .trim()
      .replace(DASHES, '-');
    setDone('');
    if (kind === 'identity' && !/^[A-Za-z]{5}[0-9]{4}[A-Za-z]$/.test(reference))
      return setFailure('Type your 10-character PAN in full, like ABCDE1234F.');
    if (!PLAIN_REFERENCE.test(reference))
      return setFailure('Use English letters and numbers, with spaces, / . or - between them.');
    if (!file) return setFailure('Choose a file to send.');
    if (file.size > CHECK_MAX_BYTES)
      return setFailure(`That file is ${megabytes(file.size)}MB. The limit is 8MB.`);

    setIsBusy(true);
    setFailure('');
    sendCheck(providerId, kind, file, reference)
      .then((saved) => {
        setIsOpen(false);
        setDone('Sent. Our team will check it.');
        setFocusOn('done');
        onSent(saved);
      })
      .catch((cause: unknown) =>
        setFailure(cause instanceof Error ? cause.message : 'Could not send that file.'),
      )
      .finally(() => setIsBusy(false));
  };

  return (
    <li className="biz-check" aria-labelledby={`${id}-name`}>
      <div className="biz-check-head">
        <h4 id={`${id}-name`}>{text.name}</h4>
        <span className={`biz-check-pill biz-check-${status}`}>{STATUS[status]}</span>
      </div>

      {check ? (
        <p className="biz-check-sent">
          {check.reference} ·{' '}
          <a href={checkFileHref(providerId, kind, 'owner')} target="_blank" rel="noreferrer">
            {check.fileName}
          </a>
        </p>
      ) : null}
      {check?.status === 'rejected' && check.reviewerNote ? (
        <p className="biz-check-note">Our team: {check.reviewerNote}</p>
      ) : null}

      {isOpen ? (
        <form className="biz-check-form" onSubmit={submit}>
          {check && check.status !== 'rejected' ? (
            <p className="biz-check-warning">
              Sending a new file puts this check back with our team.
            </p>
          ) : null}
          <label className="biz-field">
            {text.reference}
            <input
              ref={referenceRef}
              name="reference"
              // A PAN comes back masked, so it is typed afresh; the others as sent.
              defaultValue={kind === 'identity' ? '' : (check?.reference ?? '')}
              aria-describedby={kind === 'identity' && check ? `${id}-pan-hint` : undefined}
              required
              minLength={3}
              maxLength={40}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
            />
          </label>
          {kind === 'identity' && check ? (
            <p id={`${id}-pan-hint`} className="biz-status-hint">
              We don’t show your PAN again once it is sent, so type it in full.
            </p>
          ) : null}
          <label className="biz-field">
            {text.name} file
            <input
              name="file"
              type="file"
              accept={CHECK_FILE_TYPES}
              aria-describedby={`${id}-hint`}
            />
          </label>
          <p id={`${id}-hint`} className="biz-status-hint">
            JPEG, PNG, WebP or PDF, up to 8MB.
          </p>
          <div className="biz-actions">
            <button type="submit" className="svc-btn svc-btn-primary !min-h-11" disabled={isBusy}>
              {isBusy ? 'Sending…' : 'Send'}
            </button>
            {check && check.status !== 'rejected' ? (
              <button
                type="button"
                className="svc-btn svc-btn-ghost !min-h-11"
                disabled={isBusy}
                onClick={() => {
                  setIsOpen(false);
                  setFailure('');
                  setFocusOn('toggle');
                }}
              >
                Cancel
              </button>
            ) : null}
          </div>
        </form>
      ) : (
        <div className="biz-actions">
          <button
            ref={toggleRef}
            type="button"
            className="svc-btn svc-btn-outline !min-h-11"
            onClick={() => {
              setDone('');
              setIsOpen(true);
              setFocusOn('reference');
            }}
          >
            Send a new file
          </button>
        </div>
      )}

      {failure ? (
        <p role="alert" className="biz-check-failure">
          {failure}
        </p>
      ) : null}
      {done ? (
        <p ref={doneRef} tabIndex={-1} role="status" className="biz-check-done">
          {done}
        </p>
      ) : null}
    </li>
  );
}
