import { useEffect, useState } from 'react';
import type { PublicProvider, ProfessionalSettings } from '@buybuild/contracts/types';
import { zProfessionalSettings, zExpertType } from '@buybuild/contracts/schemas';
import { Button } from '@buybuild/ui/Button';
import { serviceCall, mutateService, uploadPortfolioImage, fieldClass } from '../services.api';
export function ProfessionalEditor({ businesses }: { businesses: PublicProvider[] }) {
  const [chosen, setChosen] = useState(businesses[0]?.id ?? ''),
    [data, setData] = useState<ProfessionalSettings | null>(null),
    [error, setError] = useState(''),
    [notice, setNotice] = useState(''),
    [busy, setBusy] = useState(false),
    [attempt, retry] = useState(0);
  const business = businesses.find((b) => b.id === chosen);
  useEffect(() => {
    if (!business) return;
    let current = true;
    setData(null);
    setError('');
    serviceCall(`/professionals/${business.id}/settings`, zProfessionalSettings)
      .then((d) => {
        if (current) setData(d);
      })
      .catch((e: unknown) => {
        if (current)
          setError(e instanceof Error ? e.message : 'Could not load professional settings.');
      });
    return () => {
      current = false;
    };
  }, [business, attempt]);
  if (!businesses.length) return null;
  const save = async (path: string, input: unknown, method = 'POST') => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await mutateService(path, input, method);
      setNotice('Saved.');
      retry((n) => n + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save.');
    } finally {
      setBusy(false);
    }
  };
  const expert = business?.category === 'expert_advisory',
    profile = data?.profile;
  return (
    <section className="space-y-4">
      <h2 className="text-2xl font-bold">Professional profile & portfolio</h2>
      <label>
        Business
        <select className={fieldClass} value={chosen} onChange={(e) => setChosen(e.target.value)}>
          {businesses.map((b) => (
            <option key={b.id} value={b.id}>
              {b.businessName}
            </option>
          ))}
        </select>
      </label>
      {error ? (
        <div role="alert">
          {error}
          <Button variant="ghost" onClick={() => retry((n) => n + 1)}>
            Reload settings
          </Button>
        </div>
      ) : null}
      {notice ? <p role="status">{notice}</p> : null}
      {!data && !error ? (
        <p role="status">Loading professional settings…</p>
      ) : data ? (
        <>
          <details className="rounded-2xl border bg-white p-5">
            <summary className="font-bold cursor-pointer">
              {expert ? 'Expert profile & consultation modes' : 'Edit professional profile'}
            </summary>
            <form
              className="grid gap-4 mt-4"
              key={chosen + '-' + attempt}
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
                    consultationModes: expert ? f.getAll('modes') : [],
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
                  <fieldset>
                    <legend className="font-bold text-sm mb-2">Consultation modes</legend>
                    <div className="flex flex-wrap gap-4">
                      {(['video', 'chat', 'site_visit'] as const).map((m) => (
                        <label key={m}>
                          <input
                            type="checkbox"
                            name="modes"
                            value={m}
                            defaultChecked={profile?.consultationModes.includes(m)}
                          />{' '}
                          {m === 'video'
                            ? 'Video call'
                            : m === 'chat'
                              ? 'Private chat'
                              : 'Site visit'}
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
              <Button type="submit" disabled={busy}>
                Save professional profile
              </Button>
            </form>
          </details>
          <details className="rounded-2xl border bg-white p-5">
            <summary className="font-bold cursor-pointer">Add a portfolio project</summary>
            <form
              className="mt-4 grid gap-3 md:grid-cols-2"
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                const image = (
                  e.currentTarget.elements.namedItem('image') as HTMLInputElement | null
                )?.files?.[0];
                if (
                  image &&
                  image.size &&
                  (!['image/jpeg', 'image/png', 'image/webp'].includes(image.type) ||
                    image.size > 8 * 1024 * 1024)
                ) {
                  setError('Choose a JPEG, PNG or WebP image under 8 MB.');
                  return;
                }
                setBusy(true);
                setError('');
                setNotice('');
                void (async () => {
                  try {
                    const item = await mutateService(`/professionals/${chosen}/portfolio`, {
                      title: f.get('title'),
                      description: f.get('description'),
                      imageUrl: f.get('imageUrl'),
                      category: f.get('category'),
                      year: Number(f.get('year')),
                      city: f.get('city'),
                    });
                    if (image?.size) await uploadPortfolioImage(item.id, image);
                    setNotice('Saved.');
                    retry((n) => n + 1);
                  } catch (cause) {
                    setError(
                      cause instanceof Error ? cause.message : 'Could not save the project.',
                    );
                    retry((n) => n + 1);
                  } finally {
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
                />
              </label>
              <Button type="submit" disabled={busy}>
                Add project
              </Button>
            </form>
          </details>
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
                  onClick={() => void save(`/portfolio/${p.id}`, null, 'DELETE')}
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
