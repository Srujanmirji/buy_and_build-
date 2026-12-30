import { useCallback, useEffect, useState } from 'react';
import type { OwnProject } from '@buybuild/contracts/types';
import { Button } from '@buybuild/ui/Button';
import { formatPropertyPrice } from '@buybuild/utils/formatters';
import {
  fetchProjectReviewQueue,
  moderateProject,
  verifyBuilder,
  verifyProjectRera,
} from '../../../shared/api/projects.api';
import { photoAt } from '../../../shared/lib/photo-size';

type Load = { state: 'loading' } | { state: 'error'; message: string } | { state: 'ready'; projects: OwnProject[] };

/**
 * New-build projects waiting for review, oldest first. Approving publishes;
 * sending back or taking down needs a reason the builder will read. RERA and
 * builder verification are separate ticks, given only after checking the
 * state register or a registration document.
 */
export function ProjectReviewQueue({ onDecided }: { onDecided?: () => void }) {
  const [load, setLoad] = useState<Load>({ state: 'loading' });

  const refresh = useCallback(async () => {
    try {
      setLoad({ state: 'ready', projects: await fetchProjectReviewQueue() });
    } catch (cause) {
      setLoad({ state: 'error', message: cause instanceof Error ? cause.message : 'Could not load projects.' });
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return (
    <section className="space-y-4" aria-labelledby="project-queue-title">
      <div>
        <h2 id="project-queue-title" className="font-heading font-black text-lg text-slate-900">
          Projects waiting for review
        </h2>
        <p className="text-xs text-slate-600">Posted by approved builder representatives.</p>
      </div>
      {load.state === 'loading' ? (
        <p role="status" className="py-10 text-center text-sm font-bold text-slate-500">
          Loading…
        </p>
      ) : null}
      {load.state === 'error' ? (
        <div role="alert" className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-sm font-bold">
          {load.message}
          <Button variant="outline" size="sm" className="ml-3 text-xs" onClick={() => void refresh()}>
            Try again
          </Button>
        </div>
      ) : null}
      {load.state === 'ready' && load.projects.length === 0 ? (
        <p className="py-10 text-center text-sm font-bold text-slate-600">No projects waiting. All caught up.</p>
      ) : null}
      {load.state === 'ready'
        ? load.projects.map((project) => <ProjectReview key={JSON.stringify([project.id, project.reraNumber, project.reraState])} project={project} onDone={() => { onDecided?.(); void refresh(); }} />)
        : null}
    </section>
  );
}

function ProjectReview({ project, onDone }: { project: OwnProject; onDone: () => void }) {
  const [feedback, setFeedback] = useState('');
  const [note, setNote] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const [isReraVerified, setIsReraVerified] = useState(project.isReraVerified);
  const [isBuilderVerified, setIsBuilderVerified] = useState(project.builder.isVerified);

  const act = async (work: () => Promise<void>) => {
    setIsBusy(true);
    setNote('');
    try {
      await work();
    } catch (cause) {
      setNote(cause instanceof Error ? cause.message : 'Something went wrong.');
    } finally {
      setIsBusy(false);
    }
  };

  const decide = (decision: 'approve' | 'request_changes' | 'reject') =>
    act(async () => {
      await moderateProject(project.id, { decision, reviewerFeedback: feedback.trim() || undefined });
      onDone();
    });

  return (
    <article className="p-5 rounded-2xl bg-white border border-slate-200 space-y-3">
      <header>
        <h3 className="font-bold text-slate-900">{project.name}</h3>
        <p className="text-xs text-slate-600">
          {project.builder.name} · {project.localityPublic}, {project.city}, {project.state} · {project.projectCode}
        </p>
      </header>
      {project.media.length > 0 ? (
        <ul className="flex gap-2 overflow-x-auto">
          {project.media.slice(0, 6).map((item) => (
            <li key={item.id}>
              <img src={photoAt(item.url, 480)} alt="" loading="lazy" className="h-20 w-28 rounded-lg border border-slate-200 object-cover" />
            </li>
          ))}
        </ul>
      ) : null}
      <ul className="text-sm text-slate-800 space-y-1">
        {project.configurations.map((unit, index) => (
          <li key={index}>
            {unit.bedrooms != null ? `${unit.bedrooms} BHK ` : ''}
            {unit.propertyType.replace('_', ' ')}
            {unit.pricePaiseFrom ? ` · from ${formatPropertyPrice(unit.pricePaiseFrom)}` : ''}
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-4 text-sm">
        <label className="flex items-center gap-2 font-bold text-slate-800">
          <input
            type="checkbox"
            className="h-5 w-5"
            checked={isReraVerified}
            disabled={isBusy || !project.reraNumber}
            onChange={(event) =>
              void act(async () => {
                const next = await verifyProjectRera(project, event.target.checked);
                setIsReraVerified(next.isReraVerified);
              })
            }
          />
          RERA {project.reraNumber ? `${project.reraNumber} (${project.reraState ?? 'state not given'})` : 'not given'} checked on the
          register
        </label>
        <label className="flex items-center gap-2 font-bold text-slate-800">
          <input
            type="checkbox"
            className="h-5 w-5"
            checked={isBuilderVerified}
            disabled={isBusy}
            onChange={(event) =>
              void act(async () => {
                const next = await verifyBuilder(project.builder.id, event.target.checked);
                setIsBuilderVerified(next.isVerified);
              })
            }
          />
          Builder registration seen
        </label>
      </div>
      <label className="block text-sm font-bold text-slate-800">
        Note to the builder <span className="font-normal text-slate-600">(needed to send back or take down)</span>
        <textarea
          className="mt-1 w-full min-h-20 rounded-lg border border-slate-400 px-3 py-2 text-sm font-normal"
          value={feedback}
          onChange={(event) => setFeedback(event.target.value)}
          maxLength={2000}
        />
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" className="text-xs font-black" disabled={isBusy} onClick={() => void decide('approve')}>
          Approve and publish
        </Button>
        <Button variant="outline" size="sm" className="text-xs" disabled={isBusy} onClick={() => void decide('request_changes')}>
          Send back for changes
        </Button>
        <Button variant="ghost" size="sm" className="text-xs text-rose-800" disabled={isBusy} onClick={() => void decide('reject')}>
          Take down
        </Button>
        {note ? (
          <p role="alert" className="text-xs font-bold text-rose-800">
            {note}
          </p>
        ) : null}
      </div>
    </article>
  );
}
