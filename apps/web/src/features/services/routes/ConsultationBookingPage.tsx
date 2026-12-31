import { useEffect, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import type { ProfessionalDetail } from '@buybuild/contracts/types';
import { zProfessionalDetail } from '@buybuild/contracts/schemas';
import { formatINR } from '@buybuild/utils/formatters';
import { serviceCall, mutateService } from '../services.api';
import { ApiError } from '../../../shared/api/problem';
import { ProfessionalAvatar } from '../components/ReferenceServices';
import '../../../styles/services-reference.css';
import '../components/services-touch.css';
import { ServiceTrail } from '../components/ServiceTrail';

const dateKey = (timestamp: string) => {
  const date = new Date(timestamp);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};
const time = (timestamp: string) =>
  new Date(timestamp).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
const modeLabel = (mode: string) =>
  mode === 'video' ? 'Video call' : mode === 'chat' ? 'Private chat' : 'Site visit';

export default function ConsultationBookingPage() {
  const { providerCode } = useParams();
  const [params] = useSearchParams();
  const [data, setData] = useState<ProfessionalDetail | null>(null),
    [error, setError] = useState(''),
    [attempt, retry] = useState(0);
  const [offeringId, setOfferingId] = useState(params.get('offering') ?? ''),
    [date, setDate] = useState(''),
    [slotId, setSlot] = useState(''),
    [mode, setMode] = useState('');
  const [notes, setNotes] = useState(''),
    [address, setAddress] = useState(''),
    [pincode, setPincode] = useState('');
  const [review, setReview] = useState(false),
    [busy, setBusy] = useState(false),
    [done, setDone] = useState(false);
  const idempotencyKey = useRef(crypto.randomUUID());
  // The expert on screen now, so a late fee refresh can't land on another expert's page.
  const shownExpert = useRef(providerCode);
  shownExpert.current = providerCode;
  const alertRef = useRef<HTMLDivElement>(null);
  const [showAlert, setShowAlert] = useState(0);
  useEffect(() => {
    if (showAlert) alertRef.current?.focus();
  }, [showAlert]);
  useEffect(() => {
    let current = true;
    serviceCall(`/professionals/${encodeURIComponent(providerCode ?? '')}`, zProfessionalDetail)
      .then((result) => {
        if (current) {
          setData(result);
          setError('');
          setMode(result.profile?.consultationModes[0] ?? '');
          setOfferingId((id) => id || result.offerings[0]?.id || '');
        }
      })
      .catch((err: unknown) => {
        if (current) setError(err instanceof Error ? err.message : 'Could not load this expert.');
      });
    return () => {
      current = false;
    };
  }, [providerCode, attempt]);
  const offering = data?.offerings.find((item) => item.id === offeringId);
  const slots =
    offering?.slots
      .filter((slot) => slot.reserved < slot.capacity && new Date(slot.startsAt) > new Date())
      .sort((left, right) => left.startsAt.localeCompare(right.startsAt)) ?? [];
  const dates = [...new Set(slots.map((slot) => dateKey(slot.startsAt)))];
  const selectedSlot = slots.find((slot) => slot.id === slotId);
  useEffect(() => {
    if (
      data &&
      slotId &&
      !data.offerings
        .find((item) => item.id === offeringId)
        ?.slots.some(
          (slot) =>
            slot.id === slotId &&
            slot.reserved < slot.capacity &&
            new Date(slot.startsAt) > new Date(),
        )
    ) {
      setSlot('');
      setDate('');
      setReview(false);
      setError('This time is no longer available. Choose another appointment.');
    }
  }, [data, offeringId, slotId]);
  return (
    <div className="services-reference">
      <div className="service-appointment-page">
        <ServiceTrail
          steps={[
            { name: 'Expert advisors', to: '/services/experts' },
            {
              name: data?.provider.businessName ?? 'Expert profile',
              to: `/services/experts/${providerCode}`,
            },
            { name: 'Book appointment' },
          ]}
        />
        <section className="service-appointment-card">
          <header>
            <h1>Book appointment</h1>
            <p>
              {review
                ? 'Review the appointment before sending your request.'
                : 'Choose a date and time that works for your project.'}
            </p>
          </header>
          {error ? (
            <div ref={alertRef} tabIndex={-1} role="alert" className="service-appointment-error">
              <p>{error}</p>
              <button
                className="service-button service-button-outline"
                onClick={() => retry((n) => n + 1)}
              >
                Try again
              </button>
            </div>
          ) : null}
          {done ? (
            <div className="service-appointment-success">
              <span aria-hidden="true">✓</span>
              <h2>Appointment request sent</h2>
              <p role="status">Consultation requested. Your expert will confirm the appointment.</p>
              <Link className="service-button service-button-primary" to="/services/workspace">
                View consultation &amp; messages →
              </Link>
            </div>
          ) : !data ? (
            <div className="service-loading-card animate-pulse" role="status">
              <span className="sr-only">Loading appointment availability…</span>
            </div>
          ) : !data.profile?.isExpert ? (
            <p>This professional does not have an active expert profile.</p>
          ) : (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                if (!offering || !selectedSlot || !mode) return;
                if (!review) {
                  setReview(true);
                  return;
                }
                setBusy(true);
                setError('');
                void mutateService('/consultations', {
                  offeringId: offering.id,
                  slotId: selectedSlot.id,
                  mode,
                  notes,
                  expectedPricePaise: offering.pricePaise,
                  idempotencyKey: idempotencyKey.current,
                  ...(mode === 'site_visit' ? { address, pincode } : {}),
                })
                  .then(() => setDone(true))
                  .catch((err: unknown) => {
                    const message =
                      err instanceof Error ? err.message : 'Could not book this appointment.';
                    setError(message);
                    setShowAlert((n) => n + 1);
                    // A refused booking (fee changed): show the expert's consultations as they are now.
                    if (!(err instanceof ApiError && err.status === 409)) return;
                    const sentFor = providerCode;
                    serviceCall(
                      `/professionals/${encodeURIComponent(providerCode ?? '')}`,
                      zProfessionalDetail,
                    )
                      .then((fresh) => {
                        if (shownExpert.current !== sentFor) return;
                        setData(fresh);
                        const now = fresh.offerings.find((item) => item.id === offering.id);
                        if (now && now.pricePaise !== offering.pricePaise)
                          setError(
                            `This consultation now costs ${formatINR(now.pricePaise)}, not ${formatINR(offering.pricePaise)}. Check the new fee and book again.`,
                          );
                      })
                      .catch(() =>
                        setError(
                          `${message} We could not load the current fee; use Try again to reload.`,
                        ),
                      );
                  })
                  .finally(() => setBusy(false));
              }}
            >
              <div className="service-appointment-professional">
                <ProfessionalAvatar provider={data.provider} small />
                <div>
                  <h2>{data.provider.businessName}</h2>
                  <p>{data.profile.headline}</p>
                  <span>{data.profile.expertTypes.join(' · ')}</span>
                </div>
              </div>
              {review ? (
                <div className="service-appointment-review">
                  <h2>Review your appointment</h2>
                  <dl>
                    <div>
                      <dt>Consultation</dt>
                      <dd>{offering?.title}</dd>
                    </div>
                    <div>
                      <dt>Date</dt>
                      <dd>
                        {selectedSlot
                          ? new Date(selectedSlot.startsAt).toLocaleDateString(undefined, {
                              weekday: 'long',
                              day: 'numeric',
                              month: 'long',
                              year: 'numeric',
                            })
                          : ''}
                      </dd>
                    </div>
                    <div>
                      <dt>Time</dt>
                      <dd>
                        {selectedSlot
                          ? `${time(selectedSlot.startsAt)} – ${time(selectedSlot.endsAt)}`
                          : ''}
                      </dd>
                    </div>
                    <div>
                      <dt>Mode</dt>
                      <dd>{modeLabel(mode)}</dd>
                    </div>
                    {notes ? (
                      <div>
                        <dt>Your notes</dt>
                        <dd>{notes}</dd>
                      </div>
                    ) : null}
                    {mode === 'site_visit' ? (
                      <div>
                        <dt>Site address</dt>
                        <dd>
                          {address}, {pincode}
                        </dd>
                      </div>
                    ) : null}
                  </dl>
                </div>
              ) : (
                <>
                  <div className="service-appointment-selects">
                    <label>
                      Consultation
                      <select
                        value={offeringId}
                        required
                        onChange={(event) => {
                          setOfferingId(event.target.value);
                          setDate('');
                          setSlot('');
                        }}
                      >
                        <option value="">Choose a consultation</option>
                        {data.offerings.map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.title} · {formatINR(item.pricePaise)} / {item.unit}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Consultation mode
                      <select
                        required
                        value={mode}
                        onChange={(event) => setMode(event.target.value)}
                      >
                        {data.profile.consultationModes.map((item) => (
                          <option value={item} key={item}>
                            {modeLabel(item)}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                  {offering ? (
                    <p className="service-appointment-scope">{offering.inclusions}</p>
                  ) : (
                    <p>No consultations have been published yet. Check again later.</p>
                  )}
                  <fieldset className="service-appointment-dates">
                    <legend>Available dates</legend>
                    <div>
                      {dates.length ? (
                        dates.map((item) => (
                          <button
                            type="button"
                            aria-pressed={date === item}
                            aria-label={new Date(item + 'T12:00:00').toLocaleDateString(undefined, {
                              weekday: 'short',
                              day: 'numeric',
                              month: 'short',
                            })}
                            key={item}
                            onClick={() => {
                              setDate(item);
                              setSlot('');
                            }}
                          >
                            <span>
                              {new Date(item + 'T12:00:00').toLocaleDateString(undefined, {
                                weekday: 'short',
                              })}
                            </span>
                            <strong>{new Date(item + 'T12:00:00').getDate()}</strong>
                            <span>
                              {new Date(item + 'T12:00:00').toLocaleDateString(undefined, {
                                month: 'short',
                              })}
                            </span>
                          </button>
                        ))
                      ) : (
                        <p>No available slots for this consultation. Check again later.</p>
                      )}
                    </div>
                  </fieldset>
                  <fieldset className="service-appointment-times">
                    <legend>
                      Available times{' '}
                      <small>{Intl.DateTimeFormat().resolvedOptions().timeZone}</small>
                    </legend>
                    {date ? (
                      <div>
                        {slots
                          .filter((slot) => dateKey(slot.startsAt) === date)
                          .map((slot) => (
                            <label key={slot.id}>
                              <input
                                type="radio"
                                name="slot"
                                value={slot.id}
                                checked={slotId === slot.id}
                                required
                                onChange={() => setSlot(slot.id)}
                              />
                              <span>
                                {time(slot.startsAt)} – {time(slot.endsAt)}
                              </span>
                            </label>
                          ))}
                      </div>
                    ) : (
                      <p>Select a date to view available times.</p>
                    )}
                  </fieldset>
                  <label className="service-appointment-notes">
                    Additional notes (optional)
                    <textarea
                      name="notes"
                      maxLength={2000}
                      placeholder="What would you like to discuss?"
                      value={notes}
                      onChange={(event) => setNotes(event.target.value)}
                    />
                  </label>
                  {mode === 'site_visit' ? (
                    <div className="service-appointment-selects">
                      <label>
                        Service pincode
                        <input
                          value={pincode}
                          pattern="[1-9][0-9]{5}"
                          required
                          onChange={(event) => setPincode(event.target.value)}
                        />
                      </label>
                      <label>
                        Service address
                        <input
                          value={address}
                          minLength={5}
                          maxLength={500}
                          required
                          onChange={(event) => setAddress(event.target.value)}
                        />
                      </label>
                      <p>Serving pincodes: {offering?.pincodes.join(', ')}</p>
                    </div>
                  ) : null}
                </>
              )}
              <div className="service-appointment-total">
                <span>Consultation total</span>
                <strong>{offering ? formatINR(offering.pricePaise) : '—'}</strong>
              </div>
              <p className="service-appointment-payment">
                Pay your expert directly. No payment is collected by Buy N Build.
              </p>
              {!selectedSlot || !mode ? (
                <p id="appointment-why" className="service-appointment-payment">
                  {!selectedSlot
                    ? 'Choose a date and time to continue.'
                    : 'Choose how you want to meet to continue.'}
                </p>
              ) : null}
              <div className="service-appointment-footer">
                {review ? (
                  <button
                    type="button"
                    disabled={busy}
                    className="service-button service-button-outline"
                    onClick={() => setReview(false)}
                  >
                    Edit appointment
                  </button>
                ) : (
                  <Link
                    className="service-button service-button-outline"
                    to={`/services/experts/${providerCode}`}
                  >
                    Cancel
                  </Link>
                )}
                <button
                  type="submit"
                  className="service-button service-button-primary"
                  disabled={!selectedSlot || !mode || busy}
                  aria-describedby={!selectedSlot || !mode ? 'appointment-why' : undefined}
                >
                  {busy
                    ? 'Requesting…'
                    : review
                      ? 'Request consultation'
                      : 'Next: review appointment'}
                </button>
              </div>
            </form>
          )}
        </section>
      </div>
    </div>
  );
}
