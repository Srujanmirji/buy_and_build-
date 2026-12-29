import { useEffect, useState } from 'react';
import type { ServiceJob, ServiceSession } from '@buybuild/contracts/types';
import { zServiceSession } from '@buybuild/contracts/schemas';
import { Button } from '@buybuild/ui/Button';
import { serviceCall, mutateService, fieldClass } from '../services.api';
export function JobSessionPanel({ job }: { job: ServiceJob }) {
  const [open, setOpen] = useState(false),
    [data, setData] = useState<ServiceSession | null>(null),
    [error, setError] = useState(''),
    // Kept apart from the loading error, which each reload clears.
    [sendError, setSendError] = useState(''),
    [busy, setBusy] = useState(false),
    [attempt, retry] = useState(0);
  useEffect(() => {
    if (!open) return;
    let current = true;
    const load = () =>
      serviceCall(`/jobs/${job.id}/session`, zServiceSession)
        .then((d) => {
          if (current) {
            setData(d);
            setError('');
          }
        })
        .catch((e: unknown) => {
          if (current)
            setError(e instanceof Error ? e.message : 'Could not load this conversation.');
        });
    void load();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void load();
    }, 10000);
    return () => {
      window.clearInterval(timer);
      current = false;
    };
  }, [open, job.id, attempt]);
  if (job.viewerRole === 'admin') return null;
  const submit = async (path: string, input: unknown, method = 'POST') => {
    setBusy(true);
    setSendError('');
    try {
      await mutateService(path, input, method);
    } catch (e) {
      setSendError(e instanceof Error ? e.message : 'Could not save.');
      setBusy(false);
      return false;
    }
    // Sent. A failure from here on is one of loading, so the text is not offered to send again.
    retry((n) => n + 1);
    setBusy(false);
    return true;
  };
  return (
    <details className="rounded-xl border p-4" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary className="cursor-pointer font-bold">
        {job.niche === 'consultation' ? 'Consultation & private messages' : 'Private job messages'}
      </summary>
      {open ? (
        <div className="grid gap-4 mt-4">
          <Button variant="ghost" onClick={() => retry((n) => n + 1)}>
            Refresh conversation
          </Button>
          {error ? (
            <div role="alert">
              {error}
              <Button variant="ghost" onClick={() => retry((n) => n + 1)}>
                Reload messages
              </Button>
            </div>
          ) : null}
          {sendError ? (
            <div role="alert">
              {sendError}
              <Button variant="ghost" onClick={() => setSendError('')}>
                Dismiss
              </Button>
            </div>
          ) : null}
          {!data && !error ? (
            <p role="status">Loading conversation…</p>
          ) : data ? (
            <>
              {data.meetingUrl ? (
                <div className="rounded-xl bg-emerald-50 p-4">
                  <p className="text-sm">
                    Your expert shared this video meeting link. Open it at your appointment time.
                  </p>
                  <a
                    className="inline-flex mt-2 text-primary font-bold"
                    href={data.meetingUrl}
                    target="_blank"
                    rel="noreferrer noopener"
                  >
                    Join video consultation ↗
                  </a>
                </div>
              ) : null}
              {job.niche === 'consultation' &&
              job.viewerRole === 'provider' &&
              job.scope.includes('Mode: video') &&
              !['completed', 'cancelled', 'rejected'].includes(job.status) ? (
                <form
                  className="grid gap-3"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const f = new FormData(e.currentTarget);
                    void submit(
                      `/jobs/${job.id}/meeting`,
                      { meetingUrl: f.get('meetingUrl') },
                      'PUT',
                    );
                  }}
                >
                  <label>
                    Private video meeting link
                    <input
                      className={fieldClass}
                      name="meetingUrl"
                      type="url"
                      pattern="https://.*"
                      maxLength={2000}
                      defaultValue={data.meetingUrl ?? ''}
                      required
                    />
                  </label>
                  <p className="text-xs">
                    Use your own HTTPS meeting room. Only this job's customer and provider can
                    access the link.
                  </p>
                  <Button type="submit" variant="outline" disabled={busy}>
                    Share meeting link
                  </Button>
                </form>
              ) : null}
              <div
                className="max-h-72 overflow-y-auto space-y-3"
                aria-label="Private job conversation"
              >
                {data.messages.length ? (
                  data.messages.map((m) => (
                    <div className="rounded-xl bg-slate-50 p-3" key={m.id}>
                      <p className="text-xs font-bold">
                        {m.senderRole} · {new Date(m.createdAt).toLocaleString()}
                      </p>
                      <p className="text-sm whitespace-pre-line">{m.body}</p>
                    </div>
                  ))
                ) : (
                  <p>No messages yet.</p>
                )}
              </div>
              {!['cancelled', 'rejected'].includes(job.status) ? (
                <form
                  className="grid gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const form = e.currentTarget;
                    const f = new FormData(form);
                    void submit(`/jobs/${job.id}/messages`, { body: f.get('body') }).then((ok) => {
                      if (ok) form.reset();
                    });
                  }}
                >
                  <label>
                    Message
                    <textarea
                      name="body"
                      className={fieldClass}
                      required
                      minLength={1}
                      maxLength={2000}
                    />
                  </label>
                  <p className="text-xs">
                    Use this private thread for work details. Phone numbers remain behind contact
                    reveal.
                  </p>
                  <Button type="submit" disabled={busy}>
                    Send job message
                  </Button>
                </form>
              ) : null}
            </>
          ) : null}
        </div>
      ) : null}
    </details>
  );
}
