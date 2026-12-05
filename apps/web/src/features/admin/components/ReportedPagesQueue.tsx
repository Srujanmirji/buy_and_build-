import { useCallback, useEffect, useState } from 'react';
import type { ReportedPageSummary } from '@buybuild/contracts/types';
import { Button } from '@buybuild/ui/Button';
import { fetchReportedPages, moderateProject, resolvePageReports } from '../../../shared/api/projects.api';
import { fetchReportedSubjects, resolveSubjectReports } from '../../../shared/api/reports.api';

const REASON_LABELS: Record<keyof ReportedPageSummary['reasons'], string> = {
  wrong_info: 'Wrong details',
  not_genuine: 'Not genuine',
  abusive: 'Abusive or spam',
};

type Kind = ReportedPageSummary['subjectType'];

const KINDS: Record<Kind, { label: string; path: string; takeDown?: string; takenDown?: string }> = {
  project: {
    label: 'Project',
    path: '/properties/projects/',
    takeDown: 'Why is this project being taken down? The builder will see this.',
    takenDown: 'The builder has been told why.',
  },
  builder: { label: 'Builder', path: '/properties/builders/' },
  material: {
    label: 'Material',
    path: '/materials/',
    takeDown: 'Why is this material being taken out of the catalogue? (At least 10 characters.)',
    takenDown: 'It is out of the catalogue.',
  },
  provider: {
    label: 'Business',
    path: '/services/',
    takeDown: 'Why is this business being paused? The owner will see this. (At least 10 characters.)',
    takenDown: 'It is paused and the owner has been told why.',
  },
};

const keyOf = (item: ReportedPageSummary) => `${item.subjectType}:${item.subjectId}`;

async function fetchAllReported(): Promise<ReportedPageSummary[]> {
  const lists = await Promise.all([
    fetchReportedPages(),
    fetchReportedSubjects('material'),
    fetchReportedSubjects('provider'),
  ]);
  return lists.flat().sort((a, b) => b.openReports - a.openReports);
}

/** Closes the reports, taking the page down first or in the same call where asked. */
async function resolveReports(item: ReportedPageSummary, decision: 'dismiss' | 'actioned', takeDownReason?: string) {
  const { subjectType, subjectId } = item;
  if (subjectType === 'material' || subjectType === 'provider') {
    await resolveSubjectReports(
      subjectType,
      takeDownReason ? { subjectId, decision: 'take_down', reason: takeDownReason } : { subjectId, decision },
    );
    return;
  }
  if (takeDownReason) await moderateProject(subjectId, { decision: 'reject', reviewerFeedback: takeDownReason });
  await resolvePageReports({ subjectType, subjectId, decision });
}

/**
 * Pages people have reported: projects, builders, materials and service
 * businesses. Nothing is hidden on its own: staff read the page, then dismiss
 * the reports or act. A project, material or business can be taken down from
 * here; a builder is acted on outside this queue, then marked actioned.
 */
export function ReportedPagesQueue() {
  const [items, setItems] = useState<ReportedPageSummary[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setIsLoading(true);
    try {
      setItems(await fetchAllReported());
      setLoadError('');
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Could not load reported pages.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const close = async (item: ReportedPageSummary, decision: 'dismiss' | 'actioned', takeDownReason?: string) => {
    setBusyId(keyOf(item));
    setNotice(null);
    try {
      await resolveReports(item, decision, takeDownReason);
      setNotice(
        takeDownReason
          ? `${item.name} taken down. ${KINDS[item.subjectType].takenDown ?? ''}`
          : decision === 'dismiss'
            ? `Reports on ${item.name} dismissed.`
            : `Reports on ${item.name} marked actioned.`,
      );
      setItems((prev) => prev.filter((entry) => keyOf(entry) !== keyOf(item)));
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Could not resolve these reports.');
    } finally {
      setBusyId(null);
    }
  };

  const handleTakeDown = (item: ReportedPageSummary) => {
    const reason = window.prompt(KINDS[item.subjectType].takeDown ?? '');
    if (!reason?.trim()) return;
    void close(item, 'actioned', reason.trim());
  };

  if (isLoading) {
    return (
      <div role="status" className="py-8 text-center text-sm font-bold text-slate-500">
        Loading reported pages…
      </div>
    );
  }

  if (loadError) {
    return (
      <div role="alert" className="p-5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 text-sm font-bold">
        {loadError}
      </div>
    );
  }

  return (
    <section className="space-y-4" data-testid="reported-pages" aria-labelledby="reported-pages-heading">
      <div>
        <h2 id="reported-pages-heading" className="font-heading font-black text-lg text-slate-900">
          Reported projects, builders, materials and businesses
        </h2>
        <p className="text-xs text-slate-500 font-semibold mt-0.5">
          {items.length === 0 ? 'Nothing reported.' : `${items.length} with open reports`}
        </p>
      </div>

      {notice && (
        <div role="status" className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-bold">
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
                  <a href={`${KINDS[item.subjectType].path}${encodeURIComponent(item.code)}`} target="_blank" rel="noopener noreferrer" className="underline-offset-2 hover:underline">
                    {item.name}
                  </a>
                </p>

                <ul className="flex flex-wrap gap-x-4 gap-y-1 mt-2 text-xs font-semibold text-slate-700">
                  {(Object.keys(REASON_LABELS) as (keyof typeof REASON_LABELS)[])
                    .filter((reason) => item.reasons[reason] > 0)
                    .map((reason) => (
                      <li key={reason}>
                        {REASON_LABELS[reason]}: {item.reasons[reason]}
                      </li>
                    ))}
                </ul>

                {item.notes.length > 0 && (
                  <ul className="mt-2 space-y-1">
                    {item.notes.map((note, index) => (
                      <li key={index} className="text-xs text-slate-600 italic">
                        “{note}”
                      </li>
                    ))}
                  </ul>
                )}

                <p className="text-xs text-slate-500 font-medium mt-2">
                  First reported {new Date(item.firstReportedAt).toLocaleDateString('en-IN')}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {KINDS[item.subjectType].takeDown ? (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={busyId === keyOf(item)}
                    onClick={() => handleTakeDown(item)}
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
    </section>
  );
}
