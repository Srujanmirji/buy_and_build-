import { useCallback, useEffect, useRef, useState } from 'react';
import type { ReportedPageSummary } from '@buybuild/contracts/types';
import { Button } from '@buybuild/ui/Button';
import { formatPhone } from '@buybuild/utils/formatters';
import { fetchReportedPages, moderateProject, resolvePageReports } from '../../../shared/api/projects.api';
import { fetchReportedSubjects, resolveSubjectReports } from '../../../shared/api/reports.api';
import { ReasonDialog } from './ReasonDialog';

const REASON_LABELS: Record<keyof ReportedPageSummary['reasons'], string> = {
  wrong_info: 'Wrong details',
  not_genuine: 'Not genuine',
  abusive: 'Abusive or spam',
};

type Kind = ReportedPageSummary['subjectType'];

/** What the API takes as the reason for a take-down. */
const TAKE_DOWN_REASON_MIN = 10;
const TAKE_DOWN_REASON_MAX = 2000;

const AUDIT_ONLY = 'Reason, kept in the audit log';

/** What the take-down dialog says, and the notice after it. */
interface TakeDown {
  description: string;
  reasonLabel: string;
  done: string;
}

/** `path` is the public page; what a person wrote to another has none. */
const KINDS: Record<Kind, { label: string; path?: string; takeDown?: TakeDown }> = {
  project: {
    label: 'Project',
    path: '/properties/projects/',
    takeDown: {
      description: 'The project comes off the site and its reports are closed. The builder is sent your reason, so write it for them.',
      reasonLabel: 'Reason the builder will see',
      done: 'The builder has been told why.',
    },
  },
  builder: { label: 'Builder', path: '/properties/builders/' },
  material: {
    label: 'Material',
    path: '/materials/',
    takeDown: {
      description: 'The material leaves the catalogue for every seller, and its reports are closed. Nobody is sent the reason.',
      reasonLabel: AUDIT_ONLY,
      done: 'It is out of the catalogue.',
    },
  },
  seller: {
    label: 'Shop',
    path: '/materials/sellers/',
    takeDown: {
      description: 'The seller is suspended from selling and the reports are closed. Nobody is sent the reason.',
      reasonLabel: AUDIT_ONLY,
      done: 'The seller is suspended.',
    },
  },
  provider: {
    label: 'Business',
    path: '/services/',
    takeDown: {
      description: 'The business page is paused and its reports are closed. The owner sees your reason, so write it for them.',
      reasonLabel: 'Reason the owner will see',
      done: 'It is paused and the owner can see why.',
    },
  },
  requirement: {
    label: 'Requirement',
    takeDown: {
      description: 'The requirement comes off the board and its reports are closed. The buyer is sent your reason, so write it for them.',
      reasonLabel: 'Reason the buyer will see',
      done: 'It is off the board and the buyer has been told why.',
    },
  },
  response: {
    label: 'Response',
    takeDown: {
      description: 'The buyer no longer sees this response, and its reports are closed. Nobody is sent the reason.',
      reasonLabel: AUDIT_ONLY,
      done: 'It is removed.',
    },
  },
  // A lead cannot be taken down: the account is what staff act on, in Users.
  lead: { label: 'Lead' },
};

const keyOf = (item: ReportedPageSummary) => `${item.subjectType}:${item.subjectId}`;

const QUEUES: { label: string; fetch: () => Promise<ReportedPageSummary[]> }[] = [
  { label: 'Projects and builders', fetch: () => fetchReportedPages() },
  { label: 'Materials', fetch: () => fetchReportedSubjects('material') },
  { label: 'Shops', fetch: () => fetchReportedSubjects('seller') },
  { label: 'Businesses', fetch: () => fetchReportedSubjects('provider') },
  { label: 'Requirements', fetch: () => fetchReportedSubjects('requirement') },
  { label: 'Responses', fetch: () => fetchReportedSubjects('response') },
  { label: 'Leads', fetch: () => fetchReportedSubjects('lead') },
];

/** Every queue that loads, and a line for each that does not: one failing must not hide the rest. */
async function fetchAllReported(): Promise<{ items: ReportedPageSummary[]; failures: string[] }> {
  const results = await Promise.allSettled(QUEUES.map((queue) => queue.fetch()));
  return {
    items: results
      .flatMap((result) => (result.status === 'fulfilled' ? result.value : []))
      .sort((a, b) => b.openReports - a.openReports),
    failures: results.flatMap((result, index) =>
      result.status === 'rejected'
        ? [`${QUEUES[index]!.label}: ${result.reason instanceof Error ? result.reason.message : 'Could not load.'}`]
        : [],
    ),
  };
}

/** Closes the reports, taking the page down first or in the same call where asked. */
async function resolveReports(item: ReportedPageSummary, decision: 'dismiss' | 'actioned', takeDownReason?: string) {
  const { subjectType, subjectId } = item;
  if (subjectType !== 'project' && subjectType !== 'builder') {
    await resolveSubjectReports(
      subjectType,
      takeDownReason ? { subjectId, decision: 'take_down', reason: takeDownReason } : { subjectId, decision },
    );
    return;
  }
  if (!takeDownReason) {
    await resolvePageReports({ subjectType, subjectId, decision });
    return;
  }
  await moderateProject(subjectId, { decision: 'reject', reviewerFeedback: takeDownReason });
  await resolvePageReports({ subjectType, subjectId, decision }).catch(() => {
    // It is down already, so a second try here would be refused.
    throw new Error('It is taken down, but its reports are still open. Cancel, then choose Mark actioned.');
  });
}

/**
 * What people have reported: projects, builders, materials, shops, service businesses,
 * buyer requirements, the responses to them and leads. Nothing is hidden on its
 * own: staff read it, then dismiss the reports or act. All but a builder and a
 * lead can be taken down from here; those are acted on outside this queue, then
 * marked actioned.
 */
export function ReportedPagesQueue({ onDecided }: { onDecided?: () => void }) {
  const [items, setItems] = useState<ReportedPageSummary[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [failures, setFailures] = useState<string[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [takingDown, setTakingDown] = useState<ReportedPageSummary | null>(null);
  const noticeRef = useRef<HTMLDivElement>(null);

  // The row that held the pressed button leaves the list, so the result takes focus.
  useEffect(() => {
    if (notice) noticeRef.current?.focus();
  }, [notice]);

  const load = useCallback(async (isQuiet = false) => {
    if (!isQuiet) setIsLoading(true);
    const loaded = await fetchAllReported();
    setItems(loaded.items);
    setFailures(loaded.failures);
    setIsLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  /** Returns why it could not be saved, or null once it is. */
  const resolve = async (
    item: ReportedPageSummary,
    decision: 'dismiss' | 'actioned',
    takeDownReason?: string,
  ): Promise<string | null> => {
    setBusyId(keyOf(item));
    setNotice(null);
    try {
      await resolveReports(item, decision, takeDownReason);
      setNotice(
        takeDownReason
          ? `${item.name} taken down. ${KINDS[item.subjectType].takeDown?.done ?? ''}`
          : decision === 'dismiss'
            ? `Reports on ${item.name} dismissed.`
            : `Reports on ${item.name} marked actioned.`,
      );
      setItems((prev) => prev.filter((entry) => keyOf(entry) !== keyOf(item)));
      // The server sends only the most reported, so there may be more.
      if (items.length === 1) void load(true);
      onDecided?.();
      return null;
    } catch (error) {
      return error instanceof Error ? error.message : 'Could not resolve these reports.';
    } finally {
      setBusyId(null);
    }
  };

  const close = async (item: ReportedPageSummary, decision: 'dismiss' | 'actioned') => {
    const failure = await resolve(item, decision);
    if (failure) setNotice(failure);
  };

  // A refusal is thrown, so the dialog shows it and keeps what was typed.
  const confirmTakeDown = async (item: ReportedPageSummary, reason: string) => {
    const failure = await resolve(item, 'actioned', reason);
    if (failure) throw new Error(failure);
    setTakingDown(null);
  };

  const takeDown = takingDown ? KINDS[takingDown.subjectType].takeDown : undefined;

  if (isLoading) {
    return (
      <div role="status" className="py-8 text-center text-sm font-bold text-slate-600">
        Loading reported pages…
      </div>
    );
  }

  return (
    <section className="space-y-4" data-testid="reported-pages" aria-labelledby="reported-pages-heading">
      <div>
        <h2 id="reported-pages-heading" className="font-heading font-black text-lg text-slate-900">
          Reported projects, builders, materials, shops, businesses, requirements, responses and leads
        </h2>
        <p className="text-xs text-slate-600 font-semibold mt-0.5">
          {items.length > 0
            ? `${items.length} with open reports`
            : failures.length > 0
              ? 'Some reports did not load.'
              : 'Nothing reported.'}
        </p>
      </div>

      {failures.length > 0 && (
        <div role="alert" className="p-5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 text-sm font-bold">
          <p>These reports could not be loaded:</p>
          <ul className="mt-1 mb-3 list-disc pl-5">
            {failures.map((failure) => (
              <li key={failure}>{failure}</li>
            ))}
          </ul>
          <Button variant="outline" onClick={() => void load()}>
            Try again
          </Button>
        </div>
      )}

      {notice && (
        <div ref={noticeRef} tabIndex={-1} role="status" className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-bold">
          {notice}
        </div>
      )}

      {items.length > 0 && (
        <ul className="space-y-3">
          {items.map((item) => (
            <li
              key={keyOf(item)}
              className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-wrap items-start justify-between gap-4"
            >
              <div className="min-w-0 grow">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                    {KINDS[item.subjectType].label}
                  </span>
                  <span className="text-xs font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-100 text-amber-900">
                    {item.openReports} {item.openReports === 1 ? 'report' : 'reports'}
                  </span>
                </div>

                <p className="font-heading font-black text-base text-slate-900 mt-2">
                  {KINDS[item.subjectType].path ? (
                    <a href={`${KINDS[item.subjectType].path}${encodeURIComponent(item.code)}`} target="_blank" rel="noopener noreferrer" className="underline-offset-2 hover:underline">
                      {item.name}
                    </a>
                  ) : (
                    item.name
                  )}
                </p>

                {item.content ? (
                  <div className="mt-2">
                    <p className="text-xs font-bold text-slate-600">Reported text</p>
                    <blockquote className="mt-1 whitespace-pre-line break-words border-l-2 border-slate-300 pl-3 text-sm text-slate-900">
                      {item.content}
                    </blockquote>
                  </div>
                ) : null}

                {item.writtenBy ? (
                  <p className="mt-2 text-xs font-semibold text-slate-700">
                    Written by {item.writtenBy.name ?? 'a buyer with no name'} · {formatPhone(item.writtenBy.phone)}. You
                    can block this account in Users.
                  </p>
                ) : null}

                <ul className="flex flex-wrap gap-x-4 gap-y-1 mt-2 text-xs font-semibold text-slate-700">
                  {(Object.keys(REASON_LABELS) as (keyof typeof REASON_LABELS)[])
                    .filter((reason) => item.reasons[reason] > 0)
                    .map((reason) => (
                      <li key={reason}>
                        {REASON_LABELS[reason]}: {item.reasons[reason]}
                      </li>
                    ))}
                </ul>

                {item.notes.length > 0 && <p className="mt-2 text-xs font-bold text-slate-600">Reporters’ notes</p>}
                {item.notes.length > 0 && (
                  <ul className="mt-1 space-y-1">
                    {item.notes.map((note, index) => (
                      <li key={index} className="text-xs text-slate-600 italic">
                        “{note}”
                      </li>
                    ))}
                  </ul>
                )}

                <p className="text-xs text-slate-600 font-medium mt-2">
                  First reported {new Date(item.firstReportedAt).toLocaleDateString('en-IN')}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {KINDS[item.subjectType].takeDown ? (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={busyId === keyOf(item)}
                    onClick={() => setTakingDown(item)}
                    className="text-xs font-black"
                  >
                    Take down
                  </Button>
                ) : null}
                <Button
                  variant="outline"
                  size="sm"
                  disabled={busyId === keyOf(item)}
                  onClick={() => void close(item, 'actioned')}
                  className="text-xs font-black"
                >
                  Mark actioned
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  isLoading={busyId === keyOf(item)}
                  onClick={() => void close(item, 'dismiss')}
                  className="text-xs font-black"
                >
                  Dismiss
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <ReasonDialog
        isOpen={takingDown !== null}
        title={`Take down ${takingDown?.name ?? ''}`}
        description={takeDown?.description ?? ''}
        reasonLabel={takeDown?.reasonLabel}
        confirmLabel="Take down"
        minLength={TAKE_DOWN_REASON_MIN}
        maxLength={TAKE_DOWN_REASON_MAX}
        onConfirm={(reason) => (takingDown ? confirmTakeDown(takingDown, reason) : Promise.resolve())}
        onClose={() => setTakingDown(null)}
      />
    </section>
  );
}
