import { useState } from 'react';
import { mutateService } from '../services.api';

export function ProviderEnquiryForm({ onClose }: { onClose: () => void }) {
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [done, setDone] = useState(false);
  if (done)
    return (
      <div className="service-enquiry-receipt">
        <p role="status">Enquiry received. Our team can contact you about onboarding.</p>
        <button className="service-button service-button-primary" onClick={onClose}>
          Done
        </button>
      </div>
    );
  return (
    <form
      className="service-enquiry-form"
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        setBusy(true);
        setError('');
        void mutateService('/provider-enquiries', {
          name: form.get('name'),
          phone: form.get('phone'),
          email: form.get('email'),
        })
          .then(() => setDone(true))
          .catch((err: unknown) =>
            setError(err instanceof Error ? err.message : 'Could not save your enquiry.'),
          )
          .finally(() => setBusy(false));
      }}
    >
      <p>Leave your details to join the Buy N Build service provider network.</p>
      <label>
        Full name
        <input
          name="name"
          autoComplete="name"
          placeholder="Enter your full name"
          required
          minLength={2}
          maxLength={100}
        />
      </label>
      <label>
        Contact number
        <input
          name="phone"
          type="tel"
          autoComplete="tel"
          placeholder="Enter your contact number"
          pattern="(\+91)?[6-9][0-9]{9}"
          required
        />
      </label>
      <label>
        Email address
        <input
          name="email"
          type="email"
          autoComplete="email"
          placeholder="Enter your email address"
          maxLength={254}
          required
        />
      </label>
      {error ? <p role="alert">{error}</p> : null}
      <div className="service-dialog-actions">
        <button type="button" className="service-button service-button-outline" onClick={onClose}>
          Cancel
        </button>
        <button type="submit" className="service-button service-button-primary" disabled={busy}>
          {busy ? 'Submitting…' : 'Submit enquiry'}
        </button>
      </div>
    </form>
  );
}
