import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import type { OwnProject } from '@buybuild/contracts/types';
import { Button } from '@buybuild/ui/Button';
import { AgentWorkspaceShell } from '../components/layout/AgentWorkspaceShell';
import { ProjectDetailsForm } from '../components/projects/ProjectDetailsForm';
import { ProjectMediaManager } from '../components/projects/ProjectMediaManager';
import { ProjectUnitsEditor } from '../components/projects/ProjectUnitsEditor';
import { PROJECT_STATUS_LABEL, isEditable } from '../components/projects/project-status';
import {
  createProject,
  fetchMyProject,
  removeProjectMedia,
  setProjectConfigurations,
  submitProject,
  updateProject,
  uploadProjectMedia,
} from '../../../shared/api/projects.api';

type Load = { state: 'loading' } | { state: 'error'; message: string } | { state: 'ready'; project: OwnProject | null };

/**
 * One project, from first draft to review. Details first; unit types and
 * images once the draft exists; then "Send for review". It can be edited
 * again only if our team sends it back.
 */
export function AgentProjectFormPage() {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const [load, setLoad] = useState<Load>(projectId ? { state: 'loading' } : { state: 'ready', project: null });
  const [submitNote, setSubmitNote] = useState('');

  const refresh = useCallback(async () => {
    if (!projectId) return;
    try {
      setLoad({ state: 'ready', project: await fetchMyProject(projectId) });
    } catch (cause) {
      setLoad({ state: 'error', message: cause instanceof Error ? cause.message : 'Could not load this project.' });
    }
  }, [projectId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const project = load.state === 'ready' ? load.project : null;
  const isLocked = project !== null && !isEditable(project.status);
  const replace = (next: OwnProject) => setLoad({ state: 'ready', project: next });

  const submit = async () => {
    if (!project) return;
    setSubmitNote('');
    try {
      replace(await submitProject(project.id));
      setSubmitNote('Sent. Our team will review it before it goes live.');
    } catch (cause) {
      setSubmitNote(cause instanceof Error ? cause.message : 'Could not send it for review.');
    }
  };

  return (
    <AgentWorkspaceShell title={project ? project.name : 'New project'}>
      <div className="space-y-6" data-testid="agent-project-form">
        <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-xs font-bold text-slate-700">
          <Link to="/agent/dashboard" className="inline-flex min-h-11 items-center underline">
            Agent dashboard
          </Link>
          <span aria-hidden="true">›</span>
          <Link to="/agent/projects" className="inline-flex min-h-11 items-center underline">
            Projects
          </Link>
          <span aria-hidden="true">›</span>
          <span aria-current="page">{project ? project.name : projectId ? 'Project' : 'New project'}</span>
        </nav>

        {load.state === 'loading' ? (
          <div role="status" className="py-16 text-center text-sm font-bold text-slate-500">
            Loading the project…
          </div>
        ) : null}

        {load.state === 'error' ? (
          <div role="alert" className="p-5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 text-sm font-bold">
            {load.message}
          </div>
        ) : null}

        {load.state === 'ready' ? (
          <>
            {project ? (
              <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50 text-sm">
                <p className="font-bold text-slate-900">{PROJECT_STATUS_LABEL[project.status]}</p>
                {project.reviewerFeedback ? (
                  <p className="mt-1 font-bold text-rose-800">Our team: {project.reviewerFeedback}</p>
                ) : null}
                {isLocked ? (
                  <p className="mt-1 text-slate-700">It can be edited if our team sends it back for changes.</p>
                ) : null}
              </div>
            ) : null}

            <ProjectDetailsForm
              key={project?.id ?? 'new'}
              project={project}
              isLocked={isLocked}
              onSave={async (input) => {
                if (project) {
                  replace(await updateProject(project.id, input));
                } else {
                  const created = await createProject(input);
                  navigate(`/agent/projects/${created.id}`, { replace: true });
                }
              }}
            />

            {project ? (
              <>
                <ProjectUnitsEditor
                  units={project.configurations}
                  isLocked={isLocked}
                  onSave={async (units) => replace(await setProjectConfigurations(project.id, units))}
                />
                <ProjectMediaManager
                  media={project.media}
                  isLocked={isLocked}
                  onUpload={async (kind, file, signal) => replace(await uploadProjectMedia(project.id, kind, file, signal))}
                  onRemove={async (mediaId) => {
                    await removeProjectMedia(project.id, mediaId);
                    await refresh();
                  }}
                />
                {isLocked ? null : (
                  <div className="flex flex-wrap items-center gap-3">
                    <Button className="text-xs font-black" onClick={() => void submit()}>
                      Send for review
                    </Button>
                    {submitNote ? (
                      <p role="status" className="text-xs font-bold text-slate-700">
                        {submitNote}
                      </p>
                    ) : null}
                  </div>
                )}
              </>
            ) : (
              <p className="text-sm text-slate-700">Save the details to add unit types and photos.</p>
            )}
          </>
        ) : null}
      </div>
    </AgentWorkspaceShell>
  );
}

export default AgentProjectFormPage;
