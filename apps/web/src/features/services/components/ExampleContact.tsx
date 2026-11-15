import { useState } from 'react';
import { formatPhone } from '@buybuild/utils/formatters';
import { revealExamplePhone } from '../../../shared/lib/provider-contact';

/**
 * Contact for the dev server's example providers, without signing in.
 *
 * Real providers keep RevealContactCard and the signed-in request form. These
 * only let the visitor's side of the flow be tried before there is anyone to
 * sign in as or anything to save to: nothing here leaves the browser.
 */
export function ExampleRevealCard({
  listingCode,
  businessName,
}: {
  listingCode: string;
  businessName: string;
}) {
  const [phone, setPhone] = useState<string | null>(null);
  return (
    <div className="rounded-2xl border border-outline-variant p-5 mt-6" id="contact">
      <h2 className="font-heading font-black text-base text-on-surface">
        Connect with this professional
      </h2>
      {phone === null ? (
        <>
          <p className="mt-2 text-sm text-on-surface-variant">
            {businessName} has not subscribed, so their number is shown only when you ask for it. In
            the live app each reveal uses one of your 5 free reveals a month.
          </p>
          <button
            type="button"
            className="service-button service-button-primary mt-4"
            onClick={() => setPhone(revealExamplePhone(listingCode))}
          >
            Reveal number
          </button>
        </>
      ) : (
        <>
          <p className="mt-2 text-sm text-on-surface-variant">
            Number revealed. Example only — this number is not real.
          </p>
          <a className="service-button service-button-primary mt-4" href={`tel:${phone}`}>
            Call {formatPhone(phone)}
          </a>
        </>
      )}
    </div>
  );
}

export function ExampleEnquiryForm({
  businessName,
  onClose,
}: {
  businessName: string;
  onClose: () => void;
}) {
  const [sentBy, setSentBy] = useState('');
  if (sentBy)
    return (
      <div className="service-enquiry-receipt">
        <p role="status">
          Thanks, {sentBy}. Your enquiry is with {businessName} and they will call you back.
        </p>
        <small>Example only — nothing was sent or saved.</small>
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
        setSentBy(String(new FormData(event.currentTarget).get('name') ?? '').trim());
      }}
    >
      <p>Tell {businessName} what you need and they will get back to you.</p>
      <label>
        Your name
        <input name="name" autoComplete="name" required minLength={2} maxLength={100} />
      </label>
      <label>
        Mobile number
        <input
          name="phone"
          type="tel"
          autoComplete="tel"
          placeholder="98450 12345"
          pattern="(\+91)?[6-9][0-9]{9}"
          required
        />
      </label>
      <label>
        Area or pincode
        <input name="area" autoComplete="postal-code" placeholder="Vidyagiri or 580004" required />
      </label>
      <label>
        What do you need?
        <textarea
          name="work"
          rows={3}
          required
          maxLength={1000}
          placeholder="e.g. Leaking pipe under the kitchen sink, need someone this week"
        />
      </label>
      <div className="service-dialog-actions">
        <button type="button" className="service-button service-button-outline" onClick={onClose}>
          Cancel
        </button>
        <button type="submit" className="service-button service-button-primary">
          Send enquiry
        </button>
      </div>
    </form>
  );
}
