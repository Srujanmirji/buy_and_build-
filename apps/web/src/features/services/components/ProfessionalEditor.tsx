import { useEffect, useRef, useState } from 'react';
import type { PublicProvider, ProfessionalSettings } from '@buybuild/contracts/types';
import { zProfessionalSettings, zExpertType } from '@buybuild/contracts/schemas';
import { Button } from '@buybuild/ui/Button';
import { serviceCall, mutateService, uploadPortfolioImage, fieldClass } from '../services.api';
import { useSession } from '../../../shared/stores/session.store';
import { useFormDraft } from '../use-form-draft';
import { settleUpload } from '../../../shared/lib/settle-upload';
import { CancelUpload } from './CancelUpload';
import { ApiError } from '../../../shared/api/problem';
type FailedPhoto = {
  id: string;
  file: File;
  why: string;
  canResend: boolean;
  /** Cancelled, and the server could not say whether it has the photo. */
  isUnsure?: boolean;
};
const WRONG_PHOTO = 'Choose a JPEG, PNG or WebP image under 8 MB.';
const isPhoto = (file: File) =>
  ['image/jpeg', 'image/png', 'image/webp'].includes(file.type) && file.size <= 8 * 1024 * 1024;
const failed = (id: string, file: File, cause: unknown): FailedPhoto => ({
  id,
  file,
  why: cause instanceof Error ? cause.message : 'Could not upload the project image.',
  // Sending the same file again gets the same answer when it is the file that was refused.
  canResend: !(cause instanceof ApiError && [400, 413, 415].includes(cause.status)),
});
export function ProfessionalEditor({ businesses }: { businesses: PublicProvider[] }) {
  const [chosen, setChosen] = useState(businesses[0]?.id ?? ''),
    [data, setData] = useState<ProfessionalSettings | null>(null),
    [error, setError] = useState(''),
    // Which part of the page the reason belongs beside.
    [errorAt, setErrorAt] = useState<'load' | 'profile' | 'project' | 'image' | 'remove'>('load'),
    [notice, setNotice] = useState(''),
    [busy, setBusy] = useState(false),
    // A photo on its way can be cancelled; after that, what is stored is asked for.
    [uploading, setUploading] = useState<false | 'sending' | 'checking'>(false),
    // The photo of a saved project that did not upload, to send again, and why.
    [failedPhoto, setFailedPhoto] = useState<FailedPhoto | null>(null),
    [attempt, retry] = useState(0);
  const business = businesses.find((b) => b.id === chosen);
  const draftKey = `bnb:draft:portfolio:${useSession()?.user.id ?? ''}:${chosen}`;
  const draft = useFormDraft(draftKey);
  const hasBusiness = business !== undefined;
  // The photo controls go away once it is sent, so focus moves to "Saved.".
  const noticeRef = useRef<HTMLParagraphElement>(null);
  const focusNotice = useRef(false);
  useEffect(() => {
    if (!focusNotice.current || !notice) return;
    focusNotice.current = false;
    noticeRef.current?.focus();
  }, [notice]);
  useEffect(() => {
    if (!hasBusiness) return;
    let current = true;
    // What is on screen stays while it is read again, so nothing typed is lost.
    serviceCall(`/professionals/${chosen}/settings`, zProfessionalSettings)
      .then((d) => {
        if (current) setData(d);
      })
      .catch((e: unknown) => {
        if (current) {
          setErrorAt('load');
          setError(e instanceof Error ? e.message : 'Could not load professional settings.');
        }
      });
    return () => {
      current = false;
    };
  }, [chosen, hasBusiness, attempt]);
  const sending = useRef<AbortController | null>(null);
  // "Cancel upload" goes away when pressed, so focus moves to what happened.
  const failedRef = useRef<HTMLParagraphElement>(null);
  const focusFailed = useRef(false);
  useEffect(() => {
    if (!focusFailed.current || !failedPhoto) return;
    focusFailed.current = false;
    failedRef.current?.focus();
  }, [failedPhoto]);
  if (!businesses.length) return null;
  /** Sends a saved project's photo. A cancel is settled here; any other failure is thrown. */
  const sendPhoto = async (id: string, file: File) => {
    const controller = new AbortController();
    sending.current = controller;
    setUploading('sending');
    // A photo the project held already does not count as this one arriving.
    const before = data?.portfolio.find((p) => p.id === id)?.imageUrl;
    try {
      await uploadPortfolioImage(id, file, controller.signal);
    } catch (cause) {
      if (!controller.signal.aborted) throw cause;
      setUploading('checking');
      const outcome = await settleUpload(async () => {
        const stored = await serviceCall(
          `/professionals/${chosen}/settings`,
          zProfessionalSettings,
        );
        const item = stored.portfolio.find((p) => p.id === id);
        return (
          item !== undefined &&
          item.imageUrl !== before &&
          item.imageUrl.startsWith(`/v1/services/portfolio/${id}/image/`)
        );
      });
      if (outcome === 'sent') {
        setFailedPhoto(null);
        focusNotice.current = true;
        setNotice('The photo was already sent. Remove the project if you do not want it.');
      } else {
        focusFailed.current = true;
        setFailedPhoto({
          id,
          file,
          why:
            outcome === 'cancelled'
              ? 'Upload cancelled.'
              : 'Check whether the photo was sent before you try again.',
          canResend: true,
          isUnsure: outcome === 'unknown',
        });
      }
      return false;
    }
    return true;
  };
  const save = async (path: string, input: unknown, method = 'POST') => {
    setErrorAt(method === 'DELETE' ? 'remove' : 'profile');
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await mutateService(path, input, method);
      // A removed project has no photo left to send.
      setFailedPhoto((photo) => (path === `/portfolio/${photo?.id}` ? null : photo));
      setNotice('Saved.');
      retry((n) => n + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save.');
    } finally {
      setBusy(false);
    }
  };
  const retryPhoto = async ({ id, file }: FailedPhoto) => {
    setBusy(true);
    setNotice('');
    try {
      if (await sendPhoto(id, file)) {
        setFailedPhoto(null);
        focusNotice.current = true;
        setNotice('Saved.');
      }
      retry((n) => n + 1);
    } catch (e) {
      setFailedPhoto(failed(id, file, e));
    } finally {
      setUploading(false);
      setBusy(false);
    }
  };
  const reason = (at: typeof errorAt) =>
    error && errorAt === at ? (
      <p
        role="alert"
        id={at === 'image' ? 'portfolio-image' : undefined}
        className="text-sm text-rose-800 md:col-span-2"
      >
        {error}
      </p>
    ) : null;
  const expert = business?.category === 'expert_advisory',
    profile = data?.profile;
  return (
    <section className="space-y-4">
      <h2 className="text-2xl font-bold">Professional profile & portfolio</h2>
      <label>
        Business
        <select
          className={fieldClass}
          value={chosen}
          onChange={(e) => {
            setData(null);
            setError('');
            setFailedPhoto(null);
            setChosen(e.target.value);
          }}
        >
          {businesses.map((b) => (
            <option key={b.id} value={b.id}>
              {b.businessName}
            </option>
          ))}
        </select>
      </label>
      {error && errorAt === 'load' ? (
        <div role="alert">
          {error}
          {data ? null : (
            <Button
              variant="ghost"
              onClick={() => {
                setError('');
                retry((n) => n + 1);
              }}
            >
              Reload settings
            </Button>
          )}
        </div>
      ) : null}
      {notice ? (
        <p role="status" ref={noticeRef} tabIndex={-1}>
          {notice}
        </p>
      ) : null}
      {!data && !error ? (
        <p role="status">Loading professional settings…</p>
      ) : data ? (
        <>
          <details className="rounded-2xl border bg-white p-5">
            <summary className="font-bold cursor-pointer">
              {expert ? 'Expert profile' : 'Edit professional profile'}
            </summary>
            <form
              className="grid gap-4 mt-4"
              key={chosen}
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                void save(
                  `/professionals/${chosen}/profile`,
                  {
                    isExpert: expert,
                    headline: f.get('headline'),
                    expertTypes: expert ? f.getAll('types') : [],
                    specializations: String(f.get('specializations'))
                      .split(',')
                      .map((v) => v.trim())
                      .filter(Boolean),
                    languages: String(f.get('languages'))
                      .split(',')
                      .map((v) => v.trim())
                      .filter(Boolean),
                    consultationModes: [],
                    credentials: f.get('credentials'),
                    isActive: f.get('active') === 'on',
                  },
                  'PUT',
                );
              }}
            >
              <label>
                Professional headline
                <input
                  name="headline"
                  className={fieldClass}
                  required
                  minLength={3}
                  maxLength={160}
                  defaultValue={profile?.headline ?? ''}
                />
              </label>
              {expert ? (
                <>
                  <fieldset>
                    <legend className="font-bold text-sm mb-2">Expert types</legend>
                    <div className="grid sm:grid-cols-2 gap-2">
                      {zExpertType.options.map((t) => (
                        <label className="text-sm" key={t}>
                          <input
                            type="checkbox"
                            name="types"
                            value={t}
                            defaultChecked={profile?.expertTypes.includes(t)}
                          />{' '}
                          {t}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                </>
              ) : null}
              <label>
                Specializations (comma separated)
                <input
                  name="specializations"
                  className={fieldClass}
                  maxLength={2500}
                  defaultValue={profile?.specializations.join(', ') ?? ''}
                />
              </label>
              <label>
                Languages (comma separated)
                <input
                  name="languages"
                  className={fieldClass}
                  maxLength={500}
                  defaultValue={profile?.languages.join(', ') ?? ''}
                />
              </label>
              <label>
                Qualifications & experience
                <textarea
                  name="credentials"
                  className={fieldClass}
                  maxLength={2000}
                  defaultValue={profile?.credentials ?? ''}
                />
              </label>
              <label>
                <input name="active" type="checkbox" defaultChecked={profile?.isActive ?? true} />{' '}
                Profile available for discovery
              </label>
              <p className="text-xs">
                A profile does not grant verification. An administrator reviews verification
                separately.
              </p>
              {reason('profile')}
              <Button type="submit" disabled={busy}>
                Save professional profile
              </Button>
            </form>
          </details>
          <details className="rounded-2xl border bg-white p-5" key={draftKey}>
            <summary className="font-bold cursor-pointer">Add a portfolio project</summary>
            <form
              ref={draft.ref}
              onInput={draft.onInput}
              className="mt-4 grid gap-3 md:grid-cols-2"
              onSubmit={(e) => {
                e.preventDefault();
                const form = e.currentTarget;
                const f = new FormData(form);
                const image = (form.elements.namedItem('image') as HTMLInputElement | null)
                  ?.files?.[0];
                if (image && image.size && !isPhoto(image)) {
                  setErrorAt('image');
                  setError(WRONG_PHOTO);
                  (form.elements.namedItem('image') as HTMLInputElement).focus();
                  return;
                }
                setErrorAt('project');
                setBusy(true);
                setError('');
                setNotice('');
                void (async () => {
                  let isCreated = false;
                  let createdId = '';
                  try {
                    const item = await mutateService(`/professionals/${chosen}/portfolio`, {
                      title: f.get('title'),
                      description: f.get('description'),
                      imageUrl: f.get('imageUrl'),
                      category: f.get('category'),
                      year: Number(f.get('year')),
                      city: f.get('city'),
                    });
                    isCreated = true;
                    createdId = item.id;
                    // A cancelled photo has said what happened already.
                    if (!image?.size || (await sendPhoto(item.id, image))) {
                      setFailedPhoto(null);
                      setNotice('Saved.');
                    }
                  } catch (cause) {
                    const box = form.elements.namedItem('image') as HTMLInputElement;
                    box.value = '';
                    if (isCreated && image) setFailedPhoto(failed(createdId, image, cause));
                    else
                      setError(
                        cause instanceof Error ? cause.message : 'Could not save the project.',
                      );
                  } finally {
                    setUploading(false);
                    // A saved project leaves the form, so a second press cannot add it twice.
                    if (isCreated) {
                      form.reset();
                      draft.clear();
                      retry((n) => n + 1);
                    }
                    setBusy(false);
                  }
                })();
              }}
            >
              <label>
                Project title
                <input className={fieldClass} name="title" required minLength={3} maxLength={160} />
              </label>
              <label>
                Category
                <input
                  className={fieldClass}
                  name="category"
                  required
                  minLength={2}
                  maxLength={100}
                />
              </label>
              <label>
                Year
                <input
                  className={fieldClass}
                  name="year"
                  type="number"
                  min="1900"
                  max="2100"
                  defaultValue={new Date().getFullYear()}
                  required
                />
              </label>
              <label>
                City
                <input
                  className={fieldClass}
                  name="city"
                  defaultValue={business?.city}
                  minLength={2}
                  maxLength={100}
                  required
                />
              </label>
              <label className="md:col-span-2">
                Description
                <textarea
                  className={fieldClass}
                  name="description"
                  minLength={10}
                  maxLength={4000}
                  required
                />
              </label>
              <label className="md:col-span-2">
                Project image URL (optional, HTTPS)
                <input
                  className={fieldClass}
                  name="imageUrl"
                  type="url"
                  pattern="https://.*"
                  maxLength={2000}
                />
              </label>
              <label className="md:col-span-2">
                Or upload a project image (JPEG, PNG or WebP, up to 8 MB)
                <input
                  className={fieldClass}
                  name="image"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  aria-invalid={error && errorAt === 'image' ? true : undefined}
                  aria-describedby={error && errorAt === 'image' ? 'portfolio-image' : undefined}
                  onChange={() => {
                    if (errorAt === 'image') setError('');
                  }}
                />
              </label>
              {reason('image')}
              {reason('project')}
              {failedPhoto ? (
                <div className="text-sm md:col-span-2">
                  <p
                    ref={failedRef}
                    tabIndex={-1}
                    role="alert"
                    id="failed-photo"
                    className="text-rose-800"
                  >
                    {failedPhoto.isUnsure ? '' : 'Your project was saved without its photo. '}
                    {failedPhoto.why}
                  </p>
                  <label className="block">
                    Choose another photo (JPEG, PNG or WebP, up to 8 MB)
                    <input
                      className={`${fieldClass} aria-disabled:opacity-50`}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      aria-describedby="failed-photo"
                      aria-disabled={busy}
                      onClick={(e) => {
                        if (busy) e.preventDefault();
                      }}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (!file || busy) return;
                        if (isPhoto(file)) void retryPhoto({ ...failedPhoto, file });
                        else setFailedPhoto({ ...failedPhoto, why: WRONG_PHOTO });
                      }}
                    />
                  </label>
                  {failedPhoto.canResend ? (
                    <Button
                      variant="ghost"
                      className="aria-disabled:opacity-50"
                      aria-disabled={busy}
                      onClick={() => {
                        if (!busy) void retryPhoto(failedPhoto);
                      }}
                    >
                      Try the photo again
                    </Button>
                  ) : null}
                </div>
              ) : null}
              {uploading ? (
                <p role="status" className="text-sm md:col-span-2">
                  {uploading === 'sending' ? 'Uploading…' : 'Checking what was sent…'}
                </p>
              ) : null}
              {uploading === 'sending' ? (
                <CancelUpload onCancel={() => sending.current?.abort()} />
              ) : null}
              <Button type="submit" disabled={busy}>
                Add project
              </Button>
            </form>
          </details>
          {reason('remove')}
          <div className="grid gap-3 sm:grid-cols-2">
            {data.portfolio.map((p) => (
              <article className="rounded-xl border bg-white p-4" key={p.id}>
                <h3 className="font-bold">{p.title}</h3>
                <p className="text-xs">
                  {p.category} · {p.year} · {p.city}
                </p>
                <Button
                  variant="ghost"
                  disabled={busy}
                  onClick={() => {
                    if (window.confirm(`Remove “${p.title}” for good? This cannot be undone.`)) {
                      void save(`/portfolio/${p.id}`, null, 'DELETE');
                    }
                  }}
                >
                  Remove project
                </Button>
              </article>
            ))}
          </div>
        </>
      ) : null}
    </section>
  );
}
