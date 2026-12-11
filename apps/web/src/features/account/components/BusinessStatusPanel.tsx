import { useState } from 'react';
import { Link } from 'react-router';
import type { OwnProvider, ProviderStatusChange } from '@buybuild/contracts/types';
import { changeBusinessStatus } from '../../../shared/api/businesses.api';

type Action = ProviderStatusChange['action'];
type Status = OwnProvider['status'];

/**
 * What each status says, the one move it offers besides editing, and whether
 * it can be unlisted. The API refuses to unlist a business our team paused or
 * is reviewing, so a team pause can't be dodged by unlisting and listing again.
 */
const STATES: Partial<
  Record<Status, { label: string; note: string; move?: [Action, string]; canUnlist?: true }>
> = {
  published: {
    label: 'Live',
    note: 'People can find it in search.',
    move: ['pause', 'Pause'],
    canUnlist: true,
  },
  unavailable: {
    label: 'Paused by you',
    note: 'Hidden from search until you resume it.',
    move: ['resume', 'Resume'],
    canUnlist: true,
  },
  paused: {
    label: 'Paused by our team',
    note: 'so people cannot find it',
    move: ['request_review', 'Fix and send for review'],
  },
  pending_review: {
    label: 'Under review',
    note: 'Our team is checking it. It stays hidden until they publish it.',
  },
};

/** What to tell the owner once a move has worked. */
const DONE: Record<Action, string> = {
  pause: 'Paused. It’s hidden from search until you resume it.',
  resume: 'Live again. People can find it in search.',
  request_review: 'Sent for review. Our team will check it.',
  unlist:
    'Unlisted. Its quotes were withdrawn, unfinished bookings cancelled, and each customer told.',
};

interface BusinessStatusPanelProps {
  business: OwnProvider;
  /** The edit form is open: moves wait, so its unsaved draft isn't thrown away. */
  isLocked: boolean;
  onEdit: () => void;
  /** The business as the server now has it, and what to tell the owner. */
  onChanged: (next: OwnProvider, message: string) => void;
  /** The change failed: say why, and load the business again in case it moved under us. */
  onFailed: (listingCode: string, message: string) => void;
}

/** Where the business stands, and what the owner can do from there. */
export function BusinessStatusPanel({
  business,
  isLocked,
  onEdit,
  onChanged,
  onFailed,
}: BusinessStatusPanelProps) {
  const [busy, setBusy] = useState(false);
  const [confirmingUnlist, setConfirmingUnlist] = useState(false);

  if (business.status === 'archived')
    return (
      <div className="biz-status" role="status">
        <p>
          <strong>Unlisted.</strong> People can’t find it, and its quotes and bookings were closed.
        </p>
        <Link className="svc-btn svc-btn-outline" to="/services/list-your-business">
          List again
        </Link>
      </div>
    );

  const state = STATES[business.status];
  if (!state) return null;
  const move = state.move;

  const run = async (action: Action) => {
    setBusy(true);
    try {
      onChanged(await changeBusinessStatus(business.listingCode, action), DONE[action]);
    } catch (cause) {
      onFailed(
        business.listingCode,
        cause instanceof Error ? cause.message : 'Could not change your business.',
      );
    } finally {
      setBusy(false);
      setConfirmingUnlist(false);
    }
  };

  return (
    <div className="biz-status">
      {business.status === 'paused' ? (
        <>
          <p role="alert">
            {business.reviewerFeedback
              ? `Paused by our team, so people cannot find it: ${business.reviewerFeedback}`
              : 'Paused by our team, so people cannot find it.'}
          </p>
          <p>Fix what they asked, then send it for review.</p>
        </>
      ) : (
        <p role="status">
          <strong>{state.label}.</strong> {state.note}
        </p>
      )}

      {confirmingUnlist ? (
        <div className="biz-confirm" role="group" aria-label="Confirm unlisting">
          <p>
            Unlist {business.businessName} for good? Its quotes are withdrawn and unfinished
            bookings cancelled, and each customer is told.
          </p>
          <div className="biz-actions">
            <button
              type="button"
              className="svc-btn biz-btn-danger"
              disabled={busy}
              onClick={() => void run('unlist')}
            >
              Unlist for good
            </button>
            <button
              type="button"
              className="svc-btn svc-btn-outline"
              disabled={busy}
              // The button the owner pressed is gone; land on the safe choice.
              autoFocus
              onClick={() => setConfirmingUnlist(false)}
            >
              Keep it listed
            </button>
          </div>
        </div>
      ) : (
        <div className="biz-actions" role="group" aria-label="Business actions">
          <button
            type="button"
            className="svc-btn svc-btn-outline"
            disabled={busy}
            onClick={onEdit}
          >
            Edit details
          </button>
          {move ? (
            <button
              type="button"
              className="svc-btn svc-btn-primary"
              disabled={busy || isLocked}
              onClick={() => void run(move[0])}
            >
              {move[1]}
            </button>
          ) : null}
          {state.canUnlist ? (
            <button
              type="button"
              className="svc-btn svc-btn-ghost"
              disabled={busy || isLocked}
              onClick={() => setConfirmingUnlist(true)}
            >
              Unlist
            </button>
          ) : null}
        </div>
      )}
      {isLocked && !confirmingUnlist ? (
        <p className="biz-status-hint">Save or cancel your edits first.</p>
      ) : null}
    </div>
  );
}
