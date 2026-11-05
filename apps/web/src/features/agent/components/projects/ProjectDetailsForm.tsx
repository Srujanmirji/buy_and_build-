import { useState, type FormEvent } from 'react';
import type { OwnProject, ProjectInput } from '@buybuild/contracts/types';
import { Button } from '@buybuild/ui/Button';

const STAGES: { value: ProjectInput['constructionStatus']; label: string }[] = [
  { value: 'upcoming', label: 'New launch (not yet started)' },
  { value: 'under_construction', label: 'Under construction' },
  { value: 'ready', label: 'Ready to move' },
];

const field = 'mt-1 w-full min-h-11 rounded-lg border border-slate-400 px-3 text-sm font-normal';
const number = (value: string) => (value.trim() === '' ? null : Number(value));

/**
 * The project's own details. RERA is asked for up front because a project
 * still being built cannot go for review without it (decided 2026-11-04).
 */
export function ProjectDetailsForm({
  project,
  isLocked,
  onSave,
}: {
  project: OwnProject | null;
  isLocked: boolean;
  onSave: (input: ProjectInput) => Promise<void>;
}) {
  const [values, setValues] = useState({
    name: project?.name ?? '',
    description: project?.description ?? '',
    constructionStatus: project?.constructionStatus ?? ('under_construction' as ProjectInput['constructionStatus']),
    launchDate: project?.launchDate ?? '',
    possessionDate: project?.possessionDate ?? '',
    localityPublic: project?.localityPublic ?? '',
    city: project?.city ?? '',
    state: project?.state ?? '',
    pincode: project?.pincode ?? '',
    landAreaSqft: project?.landAreaSqft ? String(project.landAreaSqft) : '',
    towerCount: project?.towerCount ? String(project.towerCount) : '',
    totalUnits: project?.totalUnits ? String(project.totalUnits) : '',
    amenities: project?.amenities.join(', ') ?? '',
    reraNumber: project?.reraNumber ?? '',
    reraState: project?.reraState ?? '',
  });
  const [note, setNote] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const set = (key: keyof typeof values) => (value: string) => setValues((current) => ({ ...current, [key]: value }));
  const needsRera = values.constructionStatus !== 'ready';

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setIsSaving(true);
    setNote('');
    try {
      await onSave({
        name: values.name,
        description: values.description,
        constructionStatus: values.constructionStatus,
        launchDate: values.launchDate || null,
        possessionDate: values.possessionDate || null,
        localityPublic: values.localityPublic,
        city: values.city,
        state: values.state,
        pincode: values.pincode || null,
        landAreaSqft: number(values.landAreaSqft),
        towerCount: number(values.towerCount),
        totalUnits: number(values.totalUnits),
        amenities: values.amenities.split(',').map((item) => item.trim()).filter(Boolean),
        reraNumber: values.reraNumber || null,
        reraState: values.reraState || null,
      });
      setNote('Saved.');
    } catch (cause) {
      setNote(cause instanceof Error ? cause.message : 'Could not save.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <form onSubmit={(event) => void submit(event)} className="p-5 rounded-2xl bg-white border border-slate-200 space-y-4">
      <h2 className="font-heading font-black text-lg text-slate-900">Project details</h2>
      <fieldset disabled={isLocked || isSaving} className="space-y-4">
        <label className="block text-sm font-bold text-slate-800">
          Project name
          <input className={field} value={values.name} onChange={(e) => set('name')(e.target.value)} required minLength={3} maxLength={120} />
        </label>
        <label className="block text-sm font-bold text-slate-800">
          Stage
          <select
            className={field}
            value={values.constructionStatus}
            onChange={(e) => set('constructionStatus')(e.target.value)}
          >
            {STAGES.map((stage) => (
              <option key={stage.value} value={stage.value}>
                {stage.label}
              </option>
            ))}
          </select>
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm font-bold text-slate-800">
            RERA number {needsRera ? '' : <span className="font-normal text-slate-600">(optional)</span>}
            <input className={field} value={values.reraNumber} onChange={(e) => set('reraNumber')(e.target.value)} maxLength={60} required={needsRera} />
          </label>
          <label className="block text-sm font-bold text-slate-800">
            RERA state {needsRera ? '' : <span className="font-normal text-slate-600">(optional)</span>}
            <input className={field} value={values.reraState} onChange={(e) => set('reraState')(e.target.value)} maxLength={60} required={needsRera} placeholder="Karnataka" />
          </label>
        </div>
        {needsRera ? (
          <p className="text-xs text-slate-600">
            A project still being built needs its RERA registration before it can go live. Our team checks it on the state register.
          </p>
        ) : null}
        <div className="grid gap-4 sm:grid-cols-3">
          <label className="block text-sm font-bold text-slate-800">
            Locality
            <input className={field} value={values.localityPublic} onChange={(e) => set('localityPublic')(e.target.value)} required minLength={2} maxLength={120} />
          </label>
          <label className="block text-sm font-bold text-slate-800">
            City
            <input className={field} value={values.city} onChange={(e) => set('city')(e.target.value)} required minLength={2} maxLength={80} />
          </label>
          <label className="block text-sm font-bold text-slate-800">
            State
            <input className={field} value={values.state} onChange={(e) => set('state')(e.target.value)} required minLength={2} maxLength={80} />
          </label>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <label className="block text-sm font-bold text-slate-800">
            Pincode <span className="font-normal text-slate-600">(optional)</span>
            <input className={field} inputMode="numeric" value={values.pincode} onChange={(e) => set('pincode')(e.target.value.replace(/\D/g, '').slice(0, 6))} />
          </label>
          <label className="block text-sm font-bold text-slate-800">
            Launch date <span className="font-normal text-slate-600">(optional)</span>
            <input className={field} type="date" value={values.launchDate} onChange={(e) => set('launchDate')(e.target.value)} />
          </label>
          <label className="block text-sm font-bold text-slate-800">
            Possession date <span className="font-normal text-slate-600">(optional)</span>
            <input className={field} type="date" value={values.possessionDate} onChange={(e) => set('possessionDate')(e.target.value)} />
          </label>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <label className="block text-sm font-bold text-slate-800">
            Land area, sq.ft <span className="font-normal text-slate-600">(optional)</span>
            <input className={field} inputMode="numeric" value={values.landAreaSqft} onChange={(e) => set('landAreaSqft')(e.target.value.replace(/\D/g, ''))} />
          </label>
          <label className="block text-sm font-bold text-slate-800">
            Towers <span className="font-normal text-slate-600">(optional)</span>
            <input className={field} inputMode="numeric" value={values.towerCount} onChange={(e) => set('towerCount')(e.target.value.replace(/\D/g, ''))} />
          </label>
          <label className="block text-sm font-bold text-slate-800">
            Total units <span className="font-normal text-slate-600">(optional)</span>
            <input className={field} inputMode="numeric" value={values.totalUnits} onChange={(e) => set('totalUnits')(e.target.value.replace(/\D/g, ''))} />
          </label>
        </div>
        <label className="block text-sm font-bold text-slate-800">
          Amenities <span className="font-normal text-slate-600">(comma-separated, optional)</span>
          <input className={field} value={values.amenities} onChange={(e) => set('amenities')(e.target.value)} placeholder="Gym, Swimming pool, Clubhouse" />
        </label>
        <label className="block text-sm font-bold text-slate-800">
          About the project <span className="font-normal text-slate-600">(optional)</span>
          <textarea className={`${field} py-2 min-h-28`} value={values.description} onChange={(e) => set('description')(e.target.value)} maxLength={8000} />
        </label>
      </fieldset>
      {isLocked ? null : (
        <div className="flex items-center gap-3">
          <Button type="submit" disabled={isSaving} className="text-xs font-black">
            {isSaving ? 'Saving…' : project ? 'Save details' : 'Create project'}
          </Button>
          {note ? (
            <p role="status" className="text-xs font-bold text-slate-700">
              {note}
            </p>
          ) : null}
        </div>
      )}
    </form>
  );
}
