import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { Modal } from '@buybuild/ui/Modal';
import type { BlockedPerson, MyBuyerRequirement, RequirementResponse } from '@buybuild/contracts/types';
import {
  deleteRequirement,
  fetchRequirementResponses,
  updateRequirement,
} from '../../../../shared/api/requirements.api';
import { reportResponse } from '../../../../shared/api/reports.api';
import { BlockedNotice, CONTENT_REASONS, ReportOrBlock } from '../../../../shared/components/ReportOrBlock';
import { RequirementFacts, requirementTitle } from './RequirementFacts';

const STATUS_WORDS = { open: 'Open', closed: 'Closed', removed: 'Removed by our team' } as const;

const when = (iso: string) =>
  new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

interface MyRequirementCardProps {
  requirement: MyBuyerRequirement;
  onChanged: (next: MyBuyerRequirement) => void;
  onDeleted: (id: string) => void;
  /** Goes up after any block or unblock: one person may have answered several requirements. */
  blocksVersion: number;
  onBlocksChanged: () => void;
}

/**
 * One of the buyer's own requirements: its status, the responses to it, and
 * what they can do about it. Responders' phone numbers are never part of this:
 * the API does not return them, and the buyer's own is shared only if they
 * chose so when posting.
 */
export function MyRequirementCard({
  requirement,
  onChanged,
  onDeleted,
  blocksVersion,
  onBlocksChanged,
}: MyRequirementCardProps) {
  const [responses, setResponses] = useState<RequirementResponse[] | null>(null);
  const [isLoadingResponses, setIsLoadingResponses] = useState(false);
  const [problem, setProblem] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const [isConfirming, setIsConfirming] = useState(false);
  const [blocked, setBlocked] = useState<BlockedPerson | null>(null);
  const isRemoved = requirement.status === 'removed';
  const heading = `heading-${requirement.id}`;

  const run = async (action: () => Promise<void>) => {
    setProblem('');
    setIsBusy(true);
    try {
      await action();
    } catch (cause: unknown) {
      setProblem(cause instanceof Error ? cause.message : 'Something went wrong. Please try again.');
    } finally {
      setIsBusy(false);
    }
  };

  // Only the newest read counts: one from a block can arrive after the one from its Undo.
  const latestRead = useRef(0);
  const loadResponses = () =>
    run(async () => {
      const thisRead = (latestRead.current += 1);
      setIsLoadingResponses(true);
      try {
        const next = await fetchRequirementResponses(requirement.id);
        if (thisRead === latestRead.current) setResponses(next);
      } catch (cause: unknown) {
        if (thisRead === latestRead.current) throw cause;
      } finally {
        if (thisRead === latestRead.current) setIsLoadingResponses(false);
      }
    });

  useEffect(() => {
    if (blocksVersion > 0 && responses !== null) void loadResponses();
    // Only a block or an unblock reads them again.
  }, [blocksVersion]);

  const toggleOpen = () =>
    run(async () => {
      onChanged(await updateRequirement(requirement.id, { status: requirement.status === 'open' ? 'closed' : 'open' }));
    });

  const remove = () =>
    run(async () => {
      await deleteRequirement(requirement.id);
      onDeleted(requirement.id);
    });

  return (
    <li className="requirements-item" aria-labelledby={heading}>
      <div>
        <h2 id={heading}>{requirementTitle(requirement)}</h2>
        <p className="requirements-meta">
          <span className="requirements-status" data-status={requirement.status}>
            {STATUS_WORDS[requirement.status]}
          </span>
          <span>Posted {when(requirement.createdAt)}</span>
          <span>
            {requirement.responseCount === 1 ? '1 response' : `${requirement.responseCount} responses`}
          </span>
          <span>{requirement.contactPreference === 'share_phone' ? 'Your number is shared with responders' : 'Your number is private'}</span>
        </p>
      </div>

      <RequirementFacts facts={requirement} />

      {isRemoved ? (
        <p className="property-post-error" role="note">
          Our team removed this requirement{requirement.removedReason ? `: ${requirement.removedReason}` : '.'} It cannot be changed.
        </p>
      ) : null}

      {problem ? (
        <p className="property-post-error" role="alert">
          {problem}
        </p>
      ) : null}

      {blocked ? (
        <BlockedNotice key={blocked.id} blocked={blocked} whom="the person who responded" onUndone={onBlocksChanged} />
      ) : null}

      {requirement.responseCount > 0 && !responses?.length ? (
        <div className="requirements-actions">
          <button type="button" onClick={() => void loadResponses()} disabled={isLoadingResponses}>
            {isLoadingResponses ? 'Loading…' : `Show ${requirement.responseCount === 1 ? 'the response' : 'responses'}`}
          </button>
        </div>
      ) : null}

      {responses && responses.length > 0 ? (
        <>
          <ul className="requirements-responses" aria-label="Responses">
            {responses.map((response) => (
              <li key={response.id} className="requirements-response">
                <strong>{response.responderName ?? 'A Buy N Build member'}</strong>{' '}
                <span className="requirements-meta">
                  {response.responderKind === 'agent' ? 'Agent or builder' : 'Owner'} · {when(response.createdAt)}
                </span>
                <p>{response.message}</p>
                {response.listingCode ? (
                  <p>
                    <Link className="requirements-link" to={`/properties/${encodeURIComponent(response.listingCode)}`}>
                      View listing {response.listingCode}
                    </Link>
                  </p>
                ) : null}
                <ReportOrBlock
                  noun="response"
                  about={`response from ${response.responderName ?? 'A Buy N Build member'}, ${when(response.createdAt)}`}
                  className="mt-2"
                  report={{ reasons: CONTENT_REASONS, send: (body) => reportResponse(response.id, body) }}
                  block={{
                    from: 'response',
                    ref: response.id,
                    whom: 'the person who responded',
                    effect:
                      'Their responses are hidden. They can’t newly get your number, send you enquiries or see your requirements. They are not told, and your Leads don’t change.',
                    onBlocked: (person) => {
                      setBlocked(person);
                      onBlocksChanged();
                    },
                  }}
                />
              </li>
            ))}
          </ul>
          <p className="property-post-hint">
            {requirement.contactPreference === 'share_phone'
              ? 'Each person who responded was given your number and can call you. You cannot reply from here.'
              : 'Your number stays private, and there is no reply from here yet. To talk to a responder, open the listing they quote.'}
          </p>
        </>
      ) : null}

      {requirement.responseCount === 0 && !isRemoved ? (
        <p className="property-post-hint">
          No responses to show. We notify you when an approved agent, builder or owner responds.
        </p>
      ) : null}

      <div className="requirements-actions">
        {!isRemoved ? (
          <>
            <Link to={`/properties/requirements/${encodeURIComponent(requirement.id)}/edit`}>
              Change<span className="sr-only"> {requirementTitle(requirement)}</span>
            </Link>
            <button type="button" onClick={() => void toggleOpen()} disabled={isBusy}>
              {requirement.status === 'open' ? 'Close' : 'Reopen'}
              <span className="sr-only"> {requirementTitle(requirement)}</span>
            </button>
          </>
        ) : null}
        <button type="button" data-tone="danger" onClick={() => setIsConfirming(true)} disabled={isBusy}>
          Delete<span className="sr-only"> {requirementTitle(requirement)}</span>
        </button>
      </div>

      <Modal isOpen={isConfirming} onClose={() => setIsConfirming(false)} title="Delete this requirement?">
        <p>
          This deletes the requirement and {requirement.responseCount === 1 ? 'its response' : 'its responses'} for good. To
          hide it from agents and keep the responses, close it instead.
        </p>
        <div className="requirements-actions">
          <button type="button" onClick={() => setIsConfirming(false)}>
            Keep it
          </button>
          <button
            type="button"
            data-tone="danger"
            onClick={() => {
              setIsConfirming(false);
              void remove();
            }}
          >
            Delete for good
          </button>
        </div>
      </Modal>
    </li>
  );
}
