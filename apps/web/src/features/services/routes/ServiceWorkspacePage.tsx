import { JobSessionPanel } from '../components/JobSessionPanel';
import { OfferingEditor } from '../components/OfferingEditor';
import { ProfessionalEditor } from '../components/ProfessionalEditor';
import { ProviderEnquiryAdmin } from '../components/ProviderEnquiryAdmin';
import { ProviderCheckQueue } from '../components/ProviderCheckQueue';
import { ProviderReview, ServiceAdminCatalogue } from '../components/ServiceAdminCatalogue';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import type {
  OwnProvider,
  ServiceCatalogue,
  ServiceJob,
  ServiceRequest,
  ServiceWorkspace,
  ServiceJobAction,
  StaffRole,
} from '@buybuild/contracts/types';
import { zServiceCatalogue } from '@buybuild/contracts/schemas';
import { formatINR, parseRupeesToPaise } from '@buybuild/utils/formatters';
import { Button } from '@buybuild/ui/Button';
import { catalogue, workspace, mutateService, serviceCall, fieldClass } from '../services.api';
import { myBusinesses } from '../../../shared/api/businesses.api';
import { problemFrom } from '../../../shared/api/problem';
import { effectiveSessionStaffRoles, useSession } from '../../../shared/stores/session.store';
import { apiFetch } from '../../../shared/api/api-origin';

const label = (s: string) => s.replaceAll('_', ' ');
const value = (f: FormData, key: string) => String(f.get(key) ?? '').trim();
type Run = (path: string, input: unknown, method?: string) => Promise<void>;
export function availableJobActions(job: ServiceJob): ServiceJobAction['action'][] {
  if (job.viewerRole === 'admin') return job.status === 'disputed' ? ['resolve'] : [];
  if (job.viewerRole === 'customer')
    return [
      ...(job.status === 'completion_pending' ? ['complete' as const] : []),
      ...(job.status === 'milestone_review' ? ['approve_milestone' as const] : []),
      ...(job.status === 'awaiting_approval' ? ['approve_variation' as const] : []),
      ...(['requested', 'accepted', 'scheduled'].includes(job.status) ? ['cancel' as const] : []),
      ...(!['completed', 'cancelled', 'rejected', 'disputed'].includes(job.status)
        ? ['dispute' as const]
        : []),
      ...(job.status === 'completed' && job.paymentStatus === 'pay_provider_directly'
        ? ['payment_reported' as const]
        : []),
    ];
  const map: Record<string, ServiceJobAction['action'][]> = {
    requested: ['accept', 'reject'],
    accepted: job.niche === 'project' ? ['site_visit', 'schedule'] : ['schedule'],
    scheduled:
      job.niche === 'consultation'
        ? ['start_session']
        : job.niche === 'project'
          ? ['site_visit']
          : ['on_the_way'],
    on_the_way: ['arrived'],
    arrived: ['start'],
    site_visit: ['planning'],
    planning: ['milestone_work'],
    milestone_work: ['milestone_review'],
    milestone_approved: ['milestone_work', 'request_completion'],
    in_progress:
      job.niche === 'repair'
        ? ['inspection']
        : job.niche === 'recurring'
          ? ['next_visit', 'request_completion']
          : ['request_completion'],
    inspection: ['propose_variation', 'repairing'],
    repairing: ['testing'],
    testing: ['request_completion'],
  };
  return [
    ...(map[job.status] ?? []),
    ...(job.status === 'completed' && job.paymentStatus === 'customer_reported'
      ? ['payment_acknowledged' as const]
      : []),
  ];
}

function JobCard({ job, run, busy }: { job: ServiceJob; run: Run; busy: boolean }) {
  const [action, setAction] = useState<ServiceJobAction['action'] | ''>('');
  const actions = availableJobActions(job);
  useEffect(() => setAction(''), [job.status, job.paymentStatus]);
  return (
    <article className="rounded-2xl bg-white border border-slate-200 p-5 space-y-4">
      <div className="flex flex-wrap justify-between gap-3">
        <div>
          <h3 className="text-xl font-bold">{job.serviceName}</h3>
          <p className="text-sm">
            {job.providerName} · {job.viewerRole} view
          </p>
        </div>
        <span className="rounded-full bg-slate-100 px-3 py-2 text-sm font-bold">
          {label(job.status)}
        </span>
      </div>
      <p className="whitespace-pre-line text-sm">{job.scope}</p>
      {job.scheduledStart ? (
        <p className="text-sm font-bold">
          Appointment: {new Date(job.scheduledStart).toLocaleString()} –{' '}
          {job.scheduledEnd ? new Date(job.scheduledEnd).toLocaleString() : ''}
        </p>
      ) : null}
      <p className="font-bold">Agreed total: {formatINR(job.pricePaise)}</p>
      <p className="text-sm">
        {job.address}, {job.pincode}
      </p>
      <p className="text-sm">
        Direct payment: {label(job.paymentStatus)}. BuyNBuild does not collect this payment.
      </p>
      {job.arrivalCode && job.status !== 'completed' ? (
        <div className="rounded-xl bg-slate-100 p-4">
          <p className="text-sm font-bold">Your arrival code</p>
          <p className="font-mono text-3xl tracking-widest">{job.arrivalCode}</p>
          <p className="text-sm">Share it only when the professional arrives.</p>
        </div>
      ) : null}
      {job.pendingPricePaise ? (
        <div className="rounded-xl border border-amber-200 p-4">
          <p className="font-bold">Revised quote: {formatINR(job.pendingPricePaise)}</p>
          <p>{job.pendingScope}</p>
          <p>The previous total stands until the customer approves.</p>
        </div>
      ) : null}
      {actions.length ? (
        <form
          className="grid gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (!action) return;
            const f = new FormData(e.currentTarget);
            const price = value(f, 'price');
            void run(`/jobs/${job.id}/actions`, {
              action,
              ...(value(f, 'code') ? { code: value(f, 'code') } : {}),
              ...(value(f, 'resolution') ? { resolution: value(f, 'resolution') } : {}),
              ...(value(f, 'reason') ? { reason: value(f, 'reason') } : {}),
              ...(price ? { pricePaise: parseRupeesToPaise(price) } : {}),
              ...(value(f, 'scope') ? { scope: value(f, 'scope') } : {}),
              ...(value(f, 'startsAt')
                ? { startsAt: new Date(value(f, 'startsAt')).toISOString() }
                : {}),
              ...(value(f, 'endsAt') ? { endsAt: new Date(value(f, 'endsAt')).toISOString() } : {}),
            });
          }}
        >
          <label className="text-sm font-bold">
            Next action
            <select
              className={fieldClass}
              value={action}
              onChange={(e) => setAction(e.target.value as ServiceJobAction['action'])}
              required
            >
              <option value="">Choose an action</option>
              {actions.map((a) => (
                <option key={a} value={a}>
                  {label(a)}
                </option>
              ))}
            </select>
          </label>
          {(action === 'schedule' && !job.slotId) || action === 'next_visit' ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <label>
                Appointment starts
                <input className={fieldClass} type="datetime-local" name="startsAt" required />
              </label>
              <label>
                Appointment ends
                <input className={fieldClass} type="datetime-local" name="endsAt" required />
              </label>
            </div>
          ) : null}
          {action === 'resolve' ? (
            <label>
              Resolution
              <select className={fieldClass} name="resolution" required>
                <option value="resume">Resume previous work stage</option>
                <option value="cancel">Cancel job</option>
              </select>
            </label>
          ) : null}
          {action === 'start' ? (
            <label className="text-sm">
              Customer arrival code
              <input
                name="code"
                pattern="[0-9]{6}"
                maxLength={6}
                inputMode="numeric"
                className={fieldClass}
                required
              />
            </label>
          ) : null}
          {['reject', 'cancel', 'dispute', 'resolve', 'next_visit'].includes(action) ? (
            <label className="text-sm">
              Reason / visit details
              <textarea name="reason" className={fieldClass} required maxLength={2000} />
            </label>
          ) : null}
          {action === 'propose_variation' ? (
            <>
              <label className="text-sm">
                New total (₹)
                <input
                  name="price"
                  type="number"
                  min="0.01"
                  step="0.01"
                  className={fieldClass}
                  required
                />
              </label>
              <label className="text-sm">
                Revised scope
                <textarea name="scope" className={fieldClass} required minLength={5} />
              </label>
            </>
          ) : null}
          {action ? null : (
            <p id={`job-why-${job.id}`} className="text-sm text-on-surface-variant">
              Choose an action to update the job.
            </p>
          )}
          <Button
            type="submit"
            disabled={busy || !action}
            aria-describedby={action ? undefined : `job-why-${job.id}`}
          >
            Update job
          </Button>
        </form>
      ) : null}
      {job.status === 'completed' && job.viewerRole === 'customer' && !job.review ? (
        <form
          className="grid gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            void run(`/jobs/${job.id}/review`, {
              rating: Number(f.get('rating')),
              body: f.get('body'),
            });
          }}
        >
          <h4 className="font-bold">Review this completed job</h4>
          <label>
            Rating
            <select className={fieldClass} name="rating">
              {[5, 4, 3, 2, 1].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
          <label>
            Your experience
            <textarea className={fieldClass} name="body" minLength={3} maxLength={2000} required />
          </label>
          <Button type="submit" disabled={busy}>
            Submit review
          </Button>
        </form>
      ) : null}
      {job.review ? (
        <p className="text-sm">
          Customer review: {job.review.rating}/5 · {job.review.body}
        </p>
      ) : null}
      <JobSessionPanel job={job} />
      <details>
        <summary className="cursor-pointer text-sm font-bold">Job history</summary>
        <ol className="mt-3 space-y-2">
          {job.events.map((e) => (
            <li key={e.id} className="text-sm border-l-2 border-primary pl-3">
              <strong>{label(e.action)}</strong> · {new Date(e.createdAt).toLocaleString()}
              <p>{e.detail}</p>
            </li>
          ))}
        </ol>
      </details>
    </article>
  );
}

function RequestCard({ request, run, busy }: { request: ServiceRequest; run: Run; busy: boolean }) {
  const [recipient, setRecipient] = useState(request.recipients[0]?.id ?? '');
  const [attachmentError, setAttachmentError] = useState('');
  const [uploading, setUploading] = useState(false);
  return (
    <article className="rounded-2xl bg-white border border-slate-200 p-5 space-y-4">
      <h3 className="text-xl font-bold">{request.serviceName}</h3>
      <p className="text-sm font-bold">
        {request.status} · {request.viewerRole} view · {request.pincode}
      </p>
      <p className="whitespace-pre-line">{request.brief}</p>
      <p className="text-sm">
        {request.address}
        {request.preferredDate ? ` · Preferred: ${request.preferredDate}` : ''}
      </p>
      <p className="text-sm">Invited: {request.recipients.map((p) => p.name).join(', ')}</p>
      {request.attachments.map((a) => (
        <a
          key={a.id}
          className="block text-primary text-sm"
          href={`/v1/services/attachments/${a.id}`}
          target="_blank"
          rel="noreferrer"
        >
          Attachment: {a.fileName}
        </a>
      ))}
      {request.viewerRole === 'customer' && request.status === 'open' ? (
        <label className="block text-sm">
          Attach a brief/photo (up to five files, 8 MB each)
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,application/pdf"
            className={fieldClass}
            disabled={uploading}
            aria-describedby={attachmentError ? `attachment-${request.id}` : undefined}
            onChange={(e) => {
              const box = e.target;
              const file = box.files?.[0];
              if (!file) return;
              setAttachmentError('');
              setUploading(true);
              void apiFetch(`/v1/services/requests/${request.id}/attachment`, {
                method: 'PUT',
                credentials: 'include',
                headers: { 'Content-Type': file.type, 'x-file-name': file.name },
                body: file,
              })
                .then(async (r) => {
                  if (!r.ok)
                    throw await problemFrom(
                      r,
                      'Attachment could not upload. Check its type and size.',
                    );
                  await run('', null, 'REFRESH');
                })
                .catch((err: unknown) =>
                  setAttachmentError(err instanceof Error ? err.message : 'Upload failed.'),
                )
                .finally(() => {
                  // Emptied, so the same file can be chosen again.
                  box.value = '';
                  setUploading(false);
                });
            }}
          />
          {uploading ? <span role="status">Uploading…</span> : null}
          {attachmentError ? (
            <span role="alert" id={`attachment-${request.id}`}>
              {attachmentError}
            </span>
          ) : null}
        </label>
      ) : null}
      <div className="grid gap-3 md:grid-cols-2">
        {request.quotes.map((q) => (
          <div key={q.id} className="rounded-xl border border-slate-200 p-4 space-y-2">
            <h4 className="font-bold">
              {q.providerName} · {formatINR(q.pricePaise)}
            </h4>
            <p className="text-sm whitespace-pre-line">{q.scope}</p>
            <p className="text-sm">Excludes: {q.exclusions || 'Nothing specified'}</p>
            <p className="text-sm">Materials: {q.materials}</p>
            <p className="text-xs">
              {q.status} · Expires {new Date(q.expiresAt).toLocaleString()}
            </p>
            {request.viewerRole === 'customer' &&
            request.status === 'open' &&
            q.status === 'offered' ? (
              <Button
                disabled={busy || new Date(q.expiresAt) <= new Date()}
                aria-describedby={
                  new Date(q.expiresAt) <= new Date() ? `quote-why-${q.id}` : undefined
                }
                onClick={() =>
                  void run(`/quotes/${q.id}/accept`, { idempotencyKey: crypto.randomUUID() })
                }
              >
                Accept quote
              </Button>
            ) : null}
            {request.viewerRole === 'customer' &&
            request.status === 'open' &&
            q.status === 'offered' &&
            new Date(q.expiresAt) <= new Date() ? (
              <p id={`quote-why-${q.id}`} className="text-sm">
                This quote has expired. Ask for a new one in the conversation.
              </p>
            ) : null}
          </div>
        ))}
      </div>
      {request.quotes.length === 0 ? (
        <p className="text-sm text-on-surface-variant">No quotes yet.</p>
      ) : null}
      {request.viewerRole === 'provider' && request.status === 'open' ? (
        <form
          className="grid gap-3 border-t border-slate-200 pt-4"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            void run(`/requests/${request.id}/quotes`, {
              providerId: recipient,
              pricePaise: parseRupeesToPaise(value(f, 'price')),
              scope: value(f, 'scope'),
              exclusions: value(f, 'exclusions'),
              materials: value(f, 'materials'),
              expiresAt: new Date(value(f, 'expires')).toISOString(),
            });
          }}
        >
          <h4 className="font-bold">Send or revise your quote</h4>
          <label>
            Your business
            <select
              className={fieldClass}
              value={recipient}
              onChange={(e) => setRecipient(e.target.value)}
            >
              {request.recipients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Total (₹)
            <input
              className={fieldClass}
              name="price"
              type="number"
              min="0.01"
              step="0.01"
              required
            />
          </label>
          <label>
            Work included
            <textarea className={fieldClass} name="scope" minLength={5} required />
          </label>
          <label>
            Exclusions
            <textarea className={fieldClass} name="exclusions" />
          </label>
          <label>
            Who supplies materials?
            <input className={fieldClass} name="materials" minLength={2} required />
          </label>
          <label>
            Quote expires
            <input
              className={fieldClass}
              type="datetime-local"
              name="expires"
              min={new Date().toISOString().slice(0, 16)}
              required
            />
          </label>
          <Button disabled={busy} type="submit">
            Send quote
          </Button>
        </form>
      ) : null}
      <details>
        <summary className="cursor-pointer text-sm font-bold">Private conversation</summary>
        <p className="text-xs mt-2">
          Use this request thread for work details. Phone numbers stay behind contact reveal.
        </p>
        {request.messages.map((m) => (
          <p key={m.id} className="text-sm p-3 rounded-xl bg-slate-50 mt-2">
            <strong>{m.senderRole}</strong> · {m.body}
          </p>
        ))}
        {request.viewerRole !== 'admin' ? (
          <form
            className="grid gap-3 mt-3"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              void run(`/requests/${request.id}/messages`, {
                providerId: recipient,
                body: f.get('body'),
              });
            }}
          >
            <label>
              Conversation with
              <select
                className={fieldClass}
                value={recipient}
                onChange={(e) => setRecipient(e.target.value)}
              >
                {request.recipients.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Message
              <textarea
                className={fieldClass}
                name="body"
                minLength={1}
                maxLength={2000}
                required
              />
            </label>
            <Button type="submit" disabled={busy}>
              Send message
            </Button>
          </form>
        ) : null}
      </details>
    </article>
  );
}

/** For staff whose role reads no requests or jobs: the page shows its other sections. */
const NO_WORK: ServiceWorkspace = { requests: [], jobs: [], offerings: [] };

export function ServiceWorkspacePage({ admin = false }: { admin?: boolean }) {
  // Each staff section asks for its own role on the server, so a role is shown,
  // and the page loads, only what that role may read. No session is a component test.
  const session = useSession();
  const staffRoles = effectiveSessionStaffRoles(session);
  const isStaffWith = (...roles: StaffRole[]) =>
    admin &&
    (!session || staffRoles.includes('head_admin') || roles.some((r) => staffRoles.includes(r)));
  const readsWork = !admin || isStaffWith('catalogue_ops', 'support');
  const runsCatalogue = isStaffWith('catalogue_ops');
  const reviewsProviders = isStaffWith('moderator');
  const checksEvidence = isStaffWith('verifier');
  const [businessId, setBusinessId] = useState('');
  const [data, setData] = useState<ServiceWorkspace | null>(null),
    [cat, setCat] = useState<ServiceCatalogue | null>(null),
    [businesses, setBusinesses] = useState<OwnProvider[]>([]),
    [error, setError] = useState(''),
    [notice, setNotice] = useState(''),
    [busy, setBusy] = useState(false),
    [attempt, retry] = useState(0);
  useEffect(() => {
    let current = true;
    setError('');
    Promise.all([
      readsWork ? workspace(admin) : NO_WORK,
      !admin
        ? catalogue()
        : runsCatalogue
          ? serviceCall('/admin/catalogue', zServiceCatalogue)
          : null,
      admin ? Promise.resolve([]) : myBusinesses(),
    ])
      .then(([w, c, b]) => {
        if (current) {
          setData(w);
          setCat(c);
          setBusinesses(b);
        }
      })
      .catch((e: unknown) => {
        if (current)
          setError(e instanceof Error ? e.message : 'Could not load your service workspace.');
      });
    return () => {
      current = false;
    };
  }, [admin, attempt, readsWork, runsCatalogue]);
  const run: Run = async (path, input, method) => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      if (method !== 'REFRESH') await mutateService(path, input, method);
      if (readsWork) setData(await workspace(admin));
      setNotice('Saved.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save.');
      throw e;
    } finally {
      setBusy(false);
    }
  };
  // Event handlers consume failures here; the form's entered values stay intact.
  const safeRun: Run = (...args) => run(...args).catch(() => undefined);
  return (
    <div className="max-w-6xl mx-auto px-4 py-8 space-y-6">
      <div className="flex flex-wrap justify-between gap-4">
        <h1 className="font-heading text-3xl font-extrabold">
          {admin ? 'Service operations' : 'My service requests & jobs'}
        </h1>
        <Link to="/services" className="font-bold text-primary">
          Browse services →
        </Link>
      </div>
      <p className="text-sm text-on-surface-variant">
        {admin
          ? 'Review service businesses, the catalogue, job history and disputes.'
          : 'Manage quotes, appointments and work progress. Pay providers directly; payment reports are acknowledgments, not BuyNBuild settlements.'}
      </p>
      {error ? (
        <div role="alert" className="rounded-xl border border-rose-200 p-4">
          {error}
          <Button variant="ghost" onClick={() => retry((n) => n + 1)}>
            Try again
          </Button>
        </div>
      ) : null}
      {notice ? <p role="status">{notice}</p> : null}
      {!data && !error ? (
        <div role="status" className="h-36 rounded-2xl bg-slate-100 animate-pulse">
          <span className="sr-only">Loading workspace…</span>
        </div>
      ) : data ? (
        <>
          {readsWork ? (
            <>
              <section className="space-y-4">
                <h2 className="text-2xl font-bold">Requests &amp; quotations</h2>
                {data.requests.length ? (
                  data.requests.map((r) => (
                    <RequestCard key={r.id} request={r} run={safeRun} busy={busy} />
                  ))
                ) : (
                  <div>
                    <p>No service requests yet.</p>
                    {!admin && businesses.length === 0 ? (
                      <Link
                        to="/services"
                        className="inline-flex min-h-11 items-center font-bold underline"
                      >
                        Find a service
                      </Link>
                    ) : null}
                  </div>
                )}
              </section>
              <section className="space-y-4">
                <h2 className="text-2xl font-bold">Bookings &amp; jobs</h2>
                {data.jobs.length ? (
                  data.jobs.map((j) => <JobCard key={j.id} job={j} run={safeRun} busy={busy} />)
                ) : (
                  <p>No service bookings yet.</p>
                )}
              </section>
            </>
          ) : null}
          {!admin ? <ProfessionalEditor businesses={businesses} /> : null}
          {runsCatalogue ? (
            <>
              <ProviderEnquiryAdmin />
              <ServiceAdminCatalogue categories={cat?.categories ?? []} run={safeRun} busy={busy} />
            </>
          ) : null}
          {reviewsProviders ? (
            <ProviderReview run={safeRun} busy={busy} canSeeEvidence={checksEvidence} />
          ) : checksEvidence ? (
            <ProviderCheckQueue />
          ) : null}
          {!admin ? (
            <section className="space-y-4">
              <h2 className="text-2xl font-bold">Provider packages &amp; availability</h2>
              {businesses.length ? (
                <details className="rounded-2xl border border-slate-200 bg-white p-5">
                  <summary className="font-bold cursor-pointer">Create a provider package</summary>
                  <form
                    className="grid md:grid-cols-2 gap-4 mt-4"
                    onSubmit={(e) => {
                      e.preventDefault();
                      const f = new FormData(e.currentTarget);
                      void safeRun('/offerings', {
                        providerId: f.get('providerId'),
                        serviceId: f.get('serviceId'),
                        title: f.get('title'),
                        pricePaise: parseRupeesToPaise(value(f, 'price')),
                        unit: f.get('unit'),
                        inclusions: f.get('inclusions'),
                        pincodes: value(f, 'pincodes')
                          .split(/[\s,]+/)
                          .filter(Boolean),
                      });
                    }}
                  >
                    <label>
                      Business
                      <select
                        className={fieldClass}
                        name="providerId"
                        value={businessId || businesses[0]?.id || ''}
                        onChange={(e) => setBusinessId(e.target.value)}
                      >
                        {businesses.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.businessName} ({b.category})
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Service
                      <select className={fieldClass} name="serviceId">
                        {cat?.services
                          .filter(
                            (s) =>
                              s.category ===
                              businesses.find((b) => b.id === (businessId || businesses[0]?.id))
                                ?.category,
                          )
                          .map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name}
                            </option>
                          ))}
                      </select>
                    </label>
                    <label>
                      Package title
                      <input name="title" className={fieldClass} required minLength={3} />
                    </label>
                    <label>
                      Price per unit (₹)
                      <input
                        name="price"
                        type="number"
                        min="0.01"
                        step="0.01"
                        className={fieldClass}
                        required
                      />
                    </label>
                    <label>
                      Unit (visit, room, appliance…)
                      <input name="unit" className={fieldClass} required />
                    </label>
                    <label>
                      Serviceable pincodes (comma separated)
                      <input name="pincodes" className={fieldClass} required />
                    </label>
                    <label className="md:col-span-2">
                      Inclusions, exclusions and material terms
                      <textarea name="inclusions" className={fieldClass} required minLength={5} />
                    </label>
                    <Button type="submit" disabled={busy}>
                      Save package
                    </Button>
                  </form>
                </details>
              ) : (
                <p>
                  Offer your services by{' '}
                  <Link to="/services/list-your-business" className="text-primary font-bold">
                    listing your business
                  </Link>
                  .
                </p>
              )}
              {data.offerings.map((o) => (
                <article
                  key={o.id}
                  className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3"
                >
                  <h3 className="font-bold">
                    {o.title} · {o.providerName} · {formatINR(o.pricePaise)} / {o.unit}
                  </h3>
                  <p className="text-sm">{o.inclusions}</p>
                  <p className="text-sm">
                    {o.isActive ? 'On sale' : 'Withdrawn'} · Pincodes {o.pincodes.join(', ')}
                  </p>
                  <Button
                    variant="outline"
                    disabled={busy}
                    onClick={() =>
                      void safeRun(`/offerings/${o.id}/active`, { isActive: !o.isActive }, 'PUT')
                    }
                  >
                    {o.isActive ? 'Withdraw package' : 'Put back on sale'}
                  </Button>
                  {businesses.some((b) => b.id === o.providerId && b.status !== 'archived') ? (
                    <OfferingEditor
                      offering={o}
                      save={async (changes) => {
                        await mutateService(`/offerings/${o.id}`, changes, 'PUT');
                        retry((n) => n + 1);
                      }}
                    />
                  ) : null}
                  <ul className="text-sm">
                    {o.slots.map((s) => (
                      <li key={s.id}>
                        {new Date(s.startsAt).toLocaleString()} —{' '}
                        {new Date(s.endsAt).toLocaleTimeString()} · {s.reserved}/{s.capacity} booked
                      </li>
                    ))}
                  </ul>
                  <form
                    className="grid md:grid-cols-4 gap-3"
                    onSubmit={(e) => {
                      e.preventDefault();
                      const f = new FormData(e.currentTarget);
                      void safeRun(`/offerings/${o.id}/slots`, {
                        startsAt: new Date(value(f, 'start')).toISOString(),
                        endsAt: new Date(value(f, 'end')).toISOString(),
                        capacity: Number(f.get('capacity')),
                      });
                    }}
                  >
                    <label className="text-sm">
                      Starts
                      <input className={fieldClass} type="datetime-local" name="start" required />
                    </label>
                    <label className="text-sm">
                      Ends
                      <input className={fieldClass} type="datetime-local" name="end" required />
                    </label>
                    <label className="text-sm">
                      Job capacity
                      <input
                        className={fieldClass}
                        type="number"
                        name="capacity"
                        min="1"
                        max="50"
                        defaultValue="1"
                        required
                      />
                    </label>
                    <Button disabled={busy} type="submit">
                      Add slot
                    </Button>
                  </form>
                </article>
              ))}
            </section>
          ) : runsCatalogue ? (
            <section className="space-y-4">
              <h2 className="text-2xl font-bold">Service catalogue</h2>
              {cat?.services.map((s) => (
                <form
                  key={s.id}
                  className="rounded-xl border border-slate-200 bg-white p-4 grid md:grid-cols-4 gap-3"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const f = new FormData(e.currentTarget);
                    void safeRun(
                      `/admin/catalogue/${s.id}`,
                      {
                        name: f.get('name'),
                        description: f.get('description'),
                        isActive: f.get('active') === 'on',
                      },
                      'PUT',
                    );
                  }}
                >
                  <label>
                    Name
                    <input className={fieldClass} name="name" defaultValue={s.name} required />
                  </label>
                  <label>
                    Description
                    <input
                      className={fieldClass}
                      name="description"
                      defaultValue={s.description}
                      required
                    />
                  </label>
                  <label className="p-3">
                    <input type="checkbox" name="active" defaultChecked={s.isActive} /> Available
                    for discovery
                  </label>
                  <Button type="submit" disabled={busy}>
                    Save service
                  </Button>
                </form>
              ))}
            </section>
          ) : null}
        </>
      ) : null}
    </div>
  );
}

export default function ServiceWorkspaceRoute() {
  return <ServiceWorkspacePage />;
}
