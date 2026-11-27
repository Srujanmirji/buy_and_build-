import { type FormEvent, useId, useState } from 'react';
import { sendEnquiry } from '../../../shared/api/reveals.api';
import { SignInDialog } from '../../../shared/components/SignInDialog';
import { useSession } from '../../../shared/stores/session.store';

export const ENQUIRY_MIN = 10;
export const ENQUIRY_MAX = 1000;

type Props = {
  builderName: string;
  /** The project(s) the enquiry can be about. With more than one, the buyer picks. */
  projects: Array<{ projectCode: string; name: string }>;
};

type Status = { kind: 'idle' } | { kind: 'sending' } | { kind: 'sent'; projectName: string } | { kind: 'error'; message: string };

/**
 * A written enquiry to a builder's team about one project.
 *
 * The opposite of a reveal: the builder's number stays hidden and the buyer's
 * name and number go to the builder, so it is free. The form says so before
 * anything is sent. Signing in keeps what was typed and sends it straight after.
 */
export function ProjectEnquiryForm({ builderName, projects }: Props) {
  const session = useSession();
  const ids = useId();
  const [projectCode, setProjectCode] = useState(projects[0]?.projectCode ?? '');
  const [message, setMessage] = useState('');
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  const [isSigningIn, setIsSigningIn] = useState(false);

  if (projects.length === 0) return null;

  const send = async () => {
    setStatus({ kind: 'sending' });
    try {
      const sent = await sendEnquiry(projectCode, message.trim());
      setStatus({ kind: 'sent', projectName: sent.name });
    } catch (cause) {
      setStatus({ kind: 'error', message: cause instanceof Error ? cause.message : 'Could not send your enquiry.' });
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (message.trim().length < ENQUIRY_MIN) {
      setStatus({ kind: 'error', message: `Write at least ${ENQUIRY_MIN} characters.` });
      return;
    }
    if (session) void send();
    else setIsSigningIn(true);
  };

  if (status.kind === 'sent') {
    return (
      <section className="project-enquiry" id="enquiry" aria-labelledby={`${ids}-heading`}>
        <h2 id={`${ids}-heading`}>Enquiry sent</h2>
        <p role="status">
          {builderName} has your message about {status.projectName}, with your name and number. Their team will call you
          back.
        </p>
      </section>
    );
  }

  const isSending = status.kind === 'sending';

  return (
    <section className="project-enquiry" id="enquiry" aria-labelledby={`${ids}-heading`}>
      <h2 id={`${ids}-heading`}>Ask {builderName}</h2>
      <form onSubmit={handleSubmit} noValidate>
        {projects.length > 1 ? (
          <label className="project-enquiry-field">
            <span>Project</span>
            <select value={projectCode} onChange={(event) => setProjectCode(event.target.value)}>
              {projects.map((project) => (
                <option key={project.projectCode} value={project.projectCode}>
                  {project.name}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <div className="project-enquiry-field">
          <label htmlFor={`${ids}-message`}>Your question</label>
          <textarea
            id={`${ids}-message`}
            value={message}
            onChange={(event) => {
              setMessage(event.target.value);
              // An error is about what was sent; editing answers it.
              if (status.kind === 'error') setStatus({ kind: 'idle' });
            }}
            rows={4}
            maxLength={ENQUIRY_MAX}
            placeholder="Unit types, prices, floor plans, a site visit…"
            aria-describedby={`${ids}-count ${ids}-consent`}
            aria-invalid={status.kind === 'error' ? true : undefined}
          />
          <small id={`${ids}-count`}>
            {message.length} / {ENQUIRY_MAX}
          </small>
        </div>
        <p id={`${ids}-consent`} className="project-enquiry-consent">
          Sending shares your name and phone number with {builderName} so their team can call you back. It does not use
          a contact reveal.
        </p>
        {status.kind === 'error' ? (
          <p role="alert" className="project-enquiry-error">
            {status.message}
          </p>
        ) : null}
        <button type="submit" className="property-primary-button" disabled={isSending}>
          {isSending ? 'Sending…' : session ? 'Send enquiry' : 'Sign in and send'}
        </button>
      </form>

      <SignInDialog
        isOpen={isSigningIn}
        onClose={() => setIsSigningIn(false)}
        title="Sign in to send your enquiry"
        onSignedIn={() => {
          setIsSigningIn(false);
          // What they signed in for: the message they already wrote.
          void send();
        }}
      />
    </section>
  );
}
