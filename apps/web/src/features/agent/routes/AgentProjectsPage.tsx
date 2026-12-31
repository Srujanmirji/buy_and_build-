import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import type { Builder, OwnProject } from '@buybuild/contracts/types';
import { Button } from '@buybuild/ui/Button';
import { AgentWorkspaceShell } from '../components/layout/AgentWorkspaceShell';
import { fetchMyBuilder, fetchMyProjects, saveMyBuilder } from '../../../shared/api/projects.api';
import { ApiError } from '../../../shared/api/problem';
import { PROJECT_STATUS_LABEL } from '../components/projects/project-status';

type Load =
  | { state: 'loading' }
  | { state: 'not-builder'; message: string }
  | { state: 'error'; message: string }
  | { state: 'ready'; builder: Builder | null; projects: OwnProject[] };

/**
 * A builder representative's projects, and the builder profile they post
 * under. Only approved builder or developer representatives get past the
 * first check; everyone else is told how to become one.
 */
export function AgentProjectsPage() {
  const [load, setLoad] = useState<Load>({ state: 'loading' });

  const refresh = useCallback(async () => {
    setLoad({ state: 'loading' });
    try {
      const builder = await fetchMyBuilder();
      const projects = builder ? await fetchMyProjects() : [];
      setLoad({ state: 'ready', builder, projects });
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 403) {
        setLoad({ state: 'not-builder', message: cause.message });
        return;
      }
      setLoad({ state: 'error', message: cause instanceof Error ? cause.message : 'Could not load your projects.' });
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return (
    <AgentWorkspaceShell title="Projects">
      <div className="space-y-6" data-testid="agent-projects-page">
        {load.state === 'loading' ? (
          <div role="status" className="py-16 text-center text-sm font-bold text-slate-500">
            Loading your projects…
          </div>
        ) : null}

        {load.state === 'not-builder' ? (
          <div className="p-5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-950 text-sm">
            <p className="font-bold">{load.message}</p>
            <p className="mt-1">Choose “Builder representative” or “Developer representative” when you apply.</p>
          </div>
        ) : null}

        {load.state === 'error' ? (
          <div role="alert" className="p-5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 text-sm font-bold">
            {load.message}
            <Button variant="outline" size="sm" onClick={() => void refresh()} className="ml-3 text-xs">
              Try again
            </Button>
          </div>
        ) : null}

        {load.state === 'ready' ? (
          <>
            <BuilderProfile key={load.builder?.id ?? "new"} builder={load.builder} onSaved={() => void refresh()} />
            {load.builder ? <ProjectList projects={load.projects} /> : null}
          </>
        ) : null}
      </div>
    </AgentWorkspaceShell>
  );
}

function BuilderProfile({ builder, onSaved }: { builder: Builder | null; onSaved: () => void }) {
  const [name, setName] = useState(builder?.name ?? '');
  const [description, setDescription] = useState(builder?.description ?? '');
  const [year, setYear] = useState(builder?.establishedYear ? String(builder.establishedYear) : '');
  const [website, setWebsite] = useState(builder?.website ?? '');
  const [note, setNote] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setIsSaving(true);
    setNote('');
    try {
      await saveMyBuilder({
        name,
        description,
        establishedYear: year === '' ? null : Number(year),
        website: website.trim() || null,
      });
      setNote('Saved.');
      onSaved();
    } catch (cause) {
      setNote(cause instanceof Error ? cause.message : 'Could not save.');
    } finally {
      setIsSaving(false);
    }
  };

  const field = 'w-full min-h-11 rounded-lg border border-slate-400 px-3 text-sm';

  return (
    <form onSubmit={(event) => void save(event)} className="p-5 rounded-2xl bg-white border border-slate-200 space-y-4">
      <div>
        <h2 className="font-heading font-black text-lg text-slate-900">Builder profile</h2>
        <p className="text-xs text-slate-600 mt-0.5">
          Buyers see this on every project. {builder?.isVerified ? 'Our team has checked your registration papers.' : 'Our team checks it against your registration document.'}
        </p>
      </div>
      <label className="block text-sm font-bold text-slate-800">
        Builder name
        <input className={field} value={name} onChange={(event) => setName(event.target.value)} required minLength={2} maxLength={120} />
      </label>
      <label className="block text-sm font-bold text-slate-800">
        About the builder <span className="font-normal text-slate-600">(optional)</span>
        <textarea
          className={`${field} py-2 min-h-24`}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          maxLength={4000}
        />
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm font-bold text-slate-800">
          Established <span className="font-normal text-slate-600">(year, optional)</span>
          <input
            className={field}
            inputMode="numeric"
            value={year}
            onChange={(event) => setYear(event.target.value.replace(/\D/g, '').slice(0, 4))}
          />
        </label>
        <label className="block text-sm font-bold text-slate-800">
          Website <span className="font-normal text-slate-600">(optional)</span>
          <input className={field} type="url" value={website} onChange={(event) => setWebsite(event.target.value)} placeholder="https://" />
        </label>
      </div>
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={isSaving} className="text-xs font-black">
          {isSaving ? 'Saving…' : builder ? 'Save profile' : 'Create profile'}
        </Button>
        {note ? (
          <p role="status" className="text-xs font-bold text-slate-700">
            {note}
          </p>
        ) : null}
      </div>
    </form>
  );
}

function ProjectList({ projects }: { projects: OwnProject[] }) {
  return (
    <section className="space-y-3" aria-labelledby="your-projects">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="your-projects" className="font-heading font-black text-lg text-slate-900">
          Your projects
        </h2>
        <Link
          to="/agent/projects/new"
          className="inline-flex min-h-11 items-center rounded-xl bg-amber-500 px-4 text-xs font-black text-brand-ink hover:bg-amber-600"
        >
          New project
        </Link>
      </div>
      {projects.length === 0 ? (
        <p className="py-10 text-center text-sm font-bold text-slate-700">
          No projects yet. Start one, add its unit types and photos, then send it for review.
        </p>
      ) : (
        <ul className="divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-white">
          {projects.map((project) => (
            <li key={project.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div>
                <p className="font-bold text-slate-900">{project.name}</p>
                <p className="text-xs text-slate-600">
                  {PROJECT_STATUS_LABEL[project.status]} · {project.localityPublic}, {project.city}
                </p>
                {project.reviewerFeedback ? (
                  <p className="mt-1 text-xs font-bold text-rose-800">Our team: {project.reviewerFeedback}</p>
                ) : null}
              </div>
              <div className="flex gap-2">
                {project.status === 'published' ? (
                  <Link className="text-xs font-black text-slate-800 underline" to={`/properties/projects/${project.projectCode}`}>
                    View live
                  </Link>
                ) : null}
                <Link className="text-xs font-black text-amber-800 underline" to={`/agent/projects/${project.id}`}>
                  {project.status === 'draft' || project.status === 'changes_required' ? 'Edit' : 'Open'}
                </Link>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default AgentProjectsPage;
