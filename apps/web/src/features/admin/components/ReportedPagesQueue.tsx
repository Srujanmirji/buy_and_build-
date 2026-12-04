import { useCallback, useEffect, useState } from 'react';
import type { ReportedPageSummary } from '@buybuild/contracts/types';
import { Button } from '@buybuild/ui/Button';
import { fetchReportedPages, moderateProject, resolvePageReports } from '../../../shared/api/projects.api';

const REASON_LABELS: Record<keyof ReportedPageSummary['reasons'], string> = {
  wrong_info: 'Wrong details',
  not_genuine: 'Not genuine',
  abusive: 'Abusive or spam',
};

const pagePath = (item: ReportedPageSummary) =>
  item.subjectType === 'project'
    ? `/properties/projects/${encodeURIComponent(item.code)}`
    : `/properties/builders/${encodeURIComponent(item.code)}`;

/**
 * Projects and builders people have reported. Nothing is hidden on its own:
 * staff read the page, then dismiss the reports or act. A project can be taken
 * down from here; a builder is acted on outside this queue, then marked actioned.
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
      setItems(await fetchReportedPages());
      setLoadError('');
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Could not load reported projects and builders.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const close = async (item: ReportedPageSummary, decision: 'dismiss' | 'actioned', takeDownReason?: string) => {
    setBusyId(item.subjectId);
    setNotice(null);
    try {
      if (takeDownReason) {
        await moderateProject(item.subjectId, { decision: 'reject', reviewerFeedback: takeDownReason });
      }
      await resolvePageReports({ subjectType: item.subjectType, subjectId: item.subjectId, decision });
      setNotice(
        takeDownReason
          ? `${item.name} taken down. The builder has been told why.`
          : decision === 'dismiss'
            ? `Reports on ${item.name} dismissed.`
            : `Reports on ${item.name} marked actioned.`,
      );
      setItems((prev) => prev.filter((entry) => entry.subjectId !== item.subjectId));
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Could not resolve these reports.');
    } finally {
      setBusyId(null);
    }
  };

  const handleTakeDown = (item: ReportedPageSummary) => {
    const reason = window.prompt('Why is this project being taken down? The builder will see this.');
    if (!reason?.trim()) return;
    void close(item, 'actioned', reason.trim());
  };

  if (isLoading) {
    return (
      <div role="status" aria-busy="true" aria-label="Loading reported projects and builders" className="space-y-3">
        {[0, 1].map((row) => (
          <div key={row} className="rounded-2xl border border-slate-200 p-5 space-y-3">
            <div className="h-4 w-1/2 rounded bg-slate-100" />
            <div className="h-3 w-1/3 rounded bg-slate-100" />
          </div>
        ))}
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
          Reported projects and builders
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
              key={item.subjectId}
              className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-wrap items-start justify-between gap-4"
            >
              <div className="min-w-0 grow">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                    {item.subjectType === 'project' ? 'Project' : 'Builder'}
                  </span>
                  <span className="text-xs font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-100 text-amber-900">
                    {item.openReports} {item.openReports === 1 ? 'report' : 'reports'}
                  </span>
                </div>

                <p className="font-heading font-black text-base text-slate-900 mt-2">
                  <a href={pagePath(item)} target="_blank" rel="noopener noreferrer" className="underline-offset-2 hover:underline">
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
                {item.subjectType === 'project' ? (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={busyId === item.subjectId}
                    onClick={() => handleTakeDown(item)}
                    className="text-xs font-black"
                  >
                    Take down
                  </Button>
                ) : null}
                <Button
                  variant="outline"
                  size="sm"
                  disabled={busyId === item.subjectId}
                  onClick={() => void close(item, 'actioned')}
                  className="text-xs font-black"
                >
                  Mark actioned
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  isLoading={busyId === item.subjectId}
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
