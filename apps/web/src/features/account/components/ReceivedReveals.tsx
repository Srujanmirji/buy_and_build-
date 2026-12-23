import { useEffect, useId, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import type { BlockedPerson, LeadStatus, ReceivedContactReveal } from '@buybuild/contracts/types';
import { Card } from '@buybuild/ui/Card';
import { formatPhone } from '@buybuild/utils/formatters';
import { fetchReceivedReveals, updateLead } from '../../../shared/api/reveals.api';
import { blockUser, unblockUser } from '../../../shared/api/blocks.api';
import { reportLead } from '../../../shared/api/reports.api';
import { CONTENT_REASONS, focusOnMount, ReportOrBlock } from '../../../shared/components/ReportOrBlock';
import { useIsApprovedSeller } from '../../../shared/hooks/use-is-approved-seller';
import {
  LEAD_SINCE_OPTIONS,
  LEAD_STATUS_LABELS as STATUS_LABELS,
  leadSubjectPath,
  leadsCsv,
  leadsSince,
} from '../leads';
import { LeadNote } from './LeadNote';
import { StatusFilter, countByStatus } from './StatusFilter';

/**
 * Who asked for your number — the owner's half of a reveal.
 *
 * Revealing a number used to be one-way: the buyer got the owner's, and the
 * owner had no idea anyone was interested until the phone rang, if it did.
 * Now each buyer agrees, before revealing, that the owner sees their name and
 * number here, so the owner can call back.
 */
export function ReceivedReveals() {
  const [leads, setLeads] = useState<ReceivedContactReveal[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  // Opened from one listing's card: show that listing's leads only.
  const [params, setParams] = useSearchParams();
  const only = params.get('listing');
  const since = params.get('since');
  // Listing, then date: the status tabs count what is left.
  const forListing = leadsSince(
    only ? leads.filter((lead) => lead.subjectCode === only) : leads,
    since,
    new Date(),
  );
  const onlyStatus = params.get('status');
  const shown = onlyStatus ? forListing.filter((lead) => lead.status === onlyStatus) : forListing;
  const [saveErrors, setSaveErrors] = useState<Record<string, string>>({});
  const [confirmingBlock, setConfirmingBlock] = useState<string | null>(null);
  const [isBlocking, setIsBlocking] = useState(false);
  /** The lead whose Block button takes focus back when its question is cancelled. */
  const cancelledBlock = useRef<string | null>(null);
  const [blocked, setBlocked] = useState<BlockedPerson | null>(null);
  const [blockNotice, setBlockNotice] = useState('');
  // Bumped to read the leads again: a block or an unblock changes which are shown.
  const [reloads, setReloads] = useState(0);
  const isSeller = useIsApprovedSeller();

  const cancelBlock = (lead: ReceivedContactReveal) => {
    cancelledBlock.current = lead.id;
    setConfirmingBlock(null);
  };

  const blockBuyer = async (lead: ReceivedContactReveal) => {
    setIsBlocking(true);
    try {
      const block = await blockUser({ from: 'lead', ref: lead.id });
      setBlocked(block);
      setBlockNotice('');
      setConfirmingBlock(null);
      setReloads((count) => count + 1);
    } catch (cause) {
      setSaveErrors((current) => ({
        ...current,
        [lead.id]: cause instanceof Error ? cause.message : 'Could not block this buyer.',
      }));
    } finally {
      setIsBlocking(false);
    }
  };

  const undoBlock = async () => {
    if (!blocked) return;
    try {
      await unblockUser(blocked.id);
      setBlockNotice(`Unblocked ${blocked.label}.`);
      setBlocked(null);
      setReloads((count) => count + 1);
    } catch (cause) {
      setBlockNotice(cause instanceof Error ? cause.message : 'Could not unblock them.');
    }
  };

  // Shown at once; put back, with a reason, if the server says no.
  const changeStatus = (lead: ReceivedContactReveal, status: LeadStatus) => {
    const withStatus = (next: LeadStatus) =>
      setLeads((current) =>
        current.map((item) => (item.id === lead.id ? { ...item, status: next } : item)),
      );
    withStatus(status);
    setSaveErrors(({ [lead.id]: _cleared, ...rest }) => rest);
    updateLead(lead.id, { status }).catch((cause: unknown) => {
      withStatus(lead.status);
      setSaveErrors((current) => ({
        ...current,
        [lead.id]: cause instanceof Error ? cause.message : 'Could not save the status.',
      }));
    });
  };

  const saveNote = async (lead: ReceivedContactReveal, note: string) => {
    await updateLead(lead.id, { note });
    const saved = note.trim() || null;
    setLeads((current) =>
      current.map((item) => (item.id === lead.id ? { ...item, note: saved } : item)),
    );
  };

  useEffect(() => {
    let isCurrent = true;
    fetchReceivedReveals()
      .then((found) => {
        if (!isCurrent) return;
        setLeads(found);
        setError('');
      })
      .catch((cause: unknown) => {
        if (!isCurrent) return;
        setError(
          cause instanceof Error ? cause.message : 'Could not load who asked for your number.',
        );
      })
      .finally(() => {
        if (isCurrent) setIsLoading(false);
      });

    return () => {
      isCurrent = false;
    };
  }, [reloads]);

  /** Date range and download: what is shown is what is downloaded. */
  const toolbar = (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <label className="flex flex-col gap-1 text-xs font-bold text-on-surface-variant">
        Asked
        <select
          value={since ?? ''}
          onChange={(event) =>
            setParams(
              (current) => {
                const next = new URLSearchParams(current);
                if (event.target.value) next.set('since', event.target.value);
                else next.delete('since');
                return next;
              },
              { replace: true },
            )
          }
          className="min-h-[44px] rounded-xl border border-outline-variant bg-white px-3 text-sm font-bold text-on-surface cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container"
        >
          {LEAD_SINCE_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
      <button
        type="button"
        disabled={shown.length === 0}
        onClick={() => downloadCsv(shown)}
        className="min-h-[44px] rounded-xl border border-outline-variant px-4 text-sm font-bold text-on-surface cursor-pointer hover:bg-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container disabled:opacity-60 disabled:cursor-not-allowed"
      >
        Download CSV
      </button>
    </div>
  );

  return (
    <section aria-labelledby="leads-heading" className="space-y-3" id="leads">
      <h2 id="leads-heading" className="font-heading font-black text-lg text-on-surface">
        Who contacted you
      </h2>

      {isSeller ? (
        <p className="text-sm text-on-surface-variant">
          Buyers asking about the materials in your shop are on their own page.{' '}
          <Link to="/seller/enquiries" className="inline-flex min-h-[44px] items-center font-bold text-primary">
            See your material enquiries
          </Link>
        </p>
      ) : null}

      {blocked || blockNotice ? (
        // A new line for each outcome: it takes focus, as the button that was pressed is gone.
        <p
          key={blocked?.id ?? 'unblocked'}
          ref={focusOnMount}
          tabIndex={-1}
          role="status"
          className="text-sm font-bold text-on-surface"
        >
          {blocked
            ? `Blocked ${blocked.label}. Their leads are hidden and they can’t reveal your number. They are not told. ${blockNotice} `
            : blockNotice}
          {blocked ? (
            <button
              type="button"
              onClick={() => void undoBlock()}
              className="min-h-[44px] px-1 font-bold text-primary underline underline-offset-2 bg-transparent border-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container rounded"
            >
              Undo
            </button>
          ) : null}{' '}
          <Link to="/account/profile#blocked" className="font-bold text-primary">
            Blocked people
          </Link>
        </p>
      ) : null}

      {only && !isLoading && !error ? (
        <p className="text-sm text-on-surface-variant">
          Leads for one listing. The count on your listing includes buyers who chose not to share
          their details, so it can be higher.{' '}
          <Link to="/account/leads" className="font-bold text-primary">
            Show all leads
          </Link>
        </p>
      ) : null}

      {isLoading ? (
        <Card>
          <p role="status" className="text-sm font-bold text-on-surface-variant py-6 text-center">
            Loading…
          </p>
        </Card>
      ) : error ? (
        <Card>
          <p role="alert" className="text-sm font-bold text-error py-6 text-center">
            {error}
          </p>
        </Card>
      ) : leads.length > 0 && shown.length === 0 ? (
        <>
          {toolbar}
          <StatusFilter label="Show leads that are" options={leadOptions(forListing)} />
          <Card>
            <p className="text-sm text-on-surface-variant py-6 text-center">
              {onlyStatus && STATUS_LABELS[onlyStatus as LeadStatus]
                ? `No leads marked ${STATUS_LABELS[onlyStatus as LeadStatus].toLowerCase()}`
                : 'No leads'}
              {since ? ' in this period' : ''}.
            </p>
          </Card>
        </>
      ) : shown.length === 0 ? (
        <Card>
          <p className="text-sm text-on-surface-variant py-6 text-center">
            Nobody yet. When someone reveals your number or sends an enquiry about a property or service
            you have listed, their name and number appear here so you can call them back.
          </p>
        </Card>
      ) : (
        <>
          {toolbar}
          <StatusFilter label="Show leads that are" options={leadOptions(forListing)} />
          <ul className="space-y-3" data-testid="received-reveals">
            {shown.map((lead) => (
              <li key={lead.id}>
                <Card
                  padding="none"
                  className="p-5 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="font-heading font-bold text-sm text-on-surface">
                      {lead.buyerName ?? 'A buyer'}
                      {lead.kind === 'enquiry' ? (
                        <span className="ml-2 rounded-full bg-surface-container-low px-2 py-0.5 text-xs font-bold text-on-surface-variant">
                          Enquiry
                        </span>
                      ) : null}
                    </p>
                    <p className="text-xs text-on-surface-variant mt-0.5">
                      Asked about{' '}
                      <Link
                        to={leadSubjectPath(lead)}
                        className="font-bold text-on-surface underline-offset-2 hover:underline"
                      >
                        {lead.subjectName === '' ? lead.subjectCode : lead.subjectName}
                      </Link>{' '}
                      on {new Date(lead.revealedAt).toLocaleDateString('en-IN')}
                    </p>
                    {lead.message ? (
                      <blockquote className="mt-2 whitespace-pre-line break-words border-l-2 border-outline-variant pl-3 text-sm text-on-surface">
                        {lead.message}
                      </blockquote>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap items-end gap-2">
                    <LeadStatusSelect
                      status={lead.status}
                      onChange={(status) => changeStatus(lead, status)}
                    />
                    <a
                      href={`tel:${lead.buyerPhone}`}
                      className="inline-flex min-h-[44px] items-center rounded-xl border border-outline-variant px-4 text-sm font-black text-on-surface no-underline hover:bg-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container"
                    >
                      {formatPhone(lead.buyerPhone)}
                    </a>
                  </div>
                  <LeadNote note={lead.note ?? null} onSave={(note) => saveNote(lead, note)} />
                  <div className="basis-full flex flex-wrap items-start gap-x-4">
                    {confirmingBlock === lead.id ? (
                      <div
                        ref={focusOnMount}
                        tabIndex={-1}
                        role="group"
                        aria-label={`Block ${lead.buyerName ?? 'this buyer'}?`}
                        onKeyDown={(event) => {
                          if (event.key === 'Escape') cancelBlock(lead);
                        }}
                        className="basis-full rounded-xl border border-outline-variant p-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container"
                      >
                        <p className="text-sm font-bold text-on-surface">
                          Block {lead.buyerName ?? 'this buyer'}?
                        </p>
                        <p className="mt-1 text-xs text-on-surface-variant">
                          Their leads leave this list, and they can’t reveal your number or send you
                          enquiries. They are not told, and nothing is deleted. You can unblock them in
                          your profile.
                        </p>
                        <div className="mt-3 flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={isBlocking}
                            onClick={() => void blockBuyer(lead)}
                            className="min-h-[44px] rounded-xl bg-brand-ink px-4 text-sm font-black text-white border-none cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container"
                          >
                            {isBlocking ? 'Blocking…' : 'Block'}
                          </button>
                          <button
                            type="button"
                            onClick={() => cancelBlock(lead)}
                            className="min-h-[44px] rounded-xl px-3 text-sm font-bold text-on-surface-variant bg-transparent border-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        ref={(button) => {
                          if (!button || cancelledBlock.current !== lead.id) return;
                          cancelledBlock.current = null;
                          button.focus();
                        }}
                        type="button"
                        onClick={() => setConfirmingBlock(lead.id)}
                        className="min-h-[44px] text-xs font-bold text-on-surface-variant underline underline-offset-2 bg-transparent border-none cursor-pointer px-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container rounded"
                      >
                        Block this buyer
                      </button>
                    )}
                    <ReportOrBlock
                      noun="lead"
                      about={`${lead.buyerName ?? 'A buyer'}, ${lead.subjectName === '' ? lead.subjectCode : lead.subjectName}`}
                      className=""
                      report={{ reasons: CONTENT_REASONS, send: (body) => reportLead(lead.id, body) }}
                    />
                  </div>
                  {saveErrors[lead.id] ? (
                    <p role="alert" className="basis-full text-xs font-bold text-error">
                      {saveErrors[lead.id]}
                    </p>
                  ) : null}
                </Card>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

/**
 * Saves the shown leads as a file. ponytail: the list holds the newest 500 of
 * each kind, so the file does too; a server-side export when an owner outgrows that.
 */
function downloadCsv(leads: ReceivedContactReveal[]) {
  const url = URL.createObjectURL(new Blob([leadsCsv(leads)], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `leads-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

const leadOptions = (leads: ReceivedContactReveal[]) =>
  countByStatus(leads, (lead) => lead.status, Object.entries(STATUS_LABELS));

/** Where the owner is with one lead. Theirs alone; the buyer never sees it. */
function LeadStatusSelect({
  status,
  onChange,
}: {
  status: LeadStatus;
  onChange: (status: LeadStatus) => void;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-xs font-bold text-on-surface-variant">
        Status
      </label>
      <select
        id={id}
        value={status}
        onChange={(event) => onChange(event.target.value as LeadStatus)}
        className="min-h-[44px] rounded-xl border border-outline-variant bg-white px-3 text-sm font-bold text-on-surface cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container"
      >
        {(Object.keys(STATUS_LABELS) as LeadStatus[]).map((value) => (
          <option key={value} value={value}>
            {STATUS_LABELS[value]}
          </option>
        ))}
      </select>
    </div>
  );
}
