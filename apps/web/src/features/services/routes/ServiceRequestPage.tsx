import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router';
import type { ServiceCatalogue, ServiceOffering, PublicProvider } from '@buybuild/contracts/types';
import { savedName } from '@buybuild/contracts/trade-labels';
import { Button } from '@buybuild/ui/Button';
import { formatINR } from '@buybuild/utils/formatters';
import { catalogue, serviceOfferings, mutateService, fieldClass } from '../services.api';
import { findProvider, searchProviders } from '../providers-search.api';
import { useSelectedPlace, placeLabel } from '../../../shared/stores/location.store';
import { ApiError } from '../../../shared/api/problem';
import { useSession } from '../../../shared/stores/session.store';
import { useFormDraft } from '../use-form-draft';
import { sendRequestFile, settleRequestFile } from '../request-file';
import { CancelUpload } from '../components/CancelUpload';

const MAX_ATTACHMENT_BYTES = 8 * 1024 * 1024;

export default function ServiceRequestPage() {
  const [params, setParams] = useSearchParams();
  const place = useSelectedPlace();
  const [data, setData] = useState<ServiceCatalogue | null>(null),
    [people, setPeople] = useState<PublicProvider[]>([]),
    [offers, setOffers] = useState<ServiceOffering[]>([]),
    [selected, setSelected] = useState<string[]>(
      params.get('provider') ? [params.get('provider')!] : [],
    ),
    [loadError, setLoadError] = useState(''),
    [error, setError] = useState(''),
    [fileError, setFileError] = useState(''),
    [loading, setLoading] = useState(true),
    [saving, setSaving] = useState(false),
    // A file on its way can be cancelled; after that, what is stored is asked for.
    [uploading, setUploading] = useState<false | 'sending' | 'checking'>(false),
    [done, setDone] = useState(''),
    [mode, setMode] = useState('quote'),
    [attempt, retry] = useState(0),
    [offeringId, setOffering] = useState(''),
    [slotId, setSlot] = useState(''),
    [quantity, setQuantity] = useState(1);
  const serviceId =
    params.get('service') ??
    data?.services.find((s) => s.category === params.get('category'))?.id ??
    '';
  const draft = useFormDraft(`bnb:draft:request:${useSession()?.user.id ?? ''}`);
  const key = useRef(crypto.randomUUID());
  const sending = useRef<AbortController | null>(null);
  // "Cancel upload" goes away with the form, so focus moves to what happened.
  const doneRef = useRef<HTMLParagraphElement>(null);
  const cancelled = useRef(false);
  useEffect(() => {
    if (done && cancelled.current) doneRef.current?.focus();
  }, [done]);
  // One per service for as long as the page is open: a second try after a lost
  // answer finds the saved request, and another service is another request.
  const requestKeys = useRef<Record<string, string>>({});
  const providerCode = params.get('provider');
  const definition = data?.services.find((s) => s.id === serviceId);
  const offer = offers.find((o) => o.id === offeringId);
  // The service on screen now, so a late package refresh can't land on another service.
  const shownService = useRef(serviceId);
  shownService.current = serviceId;
  const alertRef = useRef<HTMLDivElement>(null);
  const [showAlert, setShowAlert] = useState(0);
  useEffect(() => {
    if (showAlert) alertRef.current?.focus();
  }, [showAlert]);
  useEffect(() => {
    let current = true;
    setLoading(true);
    setLoadError('');
    catalogue()
      .then(async (cat) => {
        const d = cat.services.find((s) => s.id === serviceId);
        const [providers, packages, chosen] = await Promise.all([
          searchProviders({ category: d?.category, city: placeLabel(place) }),
          serviceOfferings(serviceId || undefined, providerCode ?? undefined),
          providerCode ? findProvider(providerCode) : Promise.resolve(null),
        ]);
        if (current) {
          setData(cat);
          setPeople(
            chosen &&
              chosen.category === d?.category &&
              !providers.items.some((p) => p.id === chosen.id)
              ? [chosen, ...providers.items]
              : providers.items,
          );
          setOffers(packages);
        }
      })
      .catch((e: unknown) => {
        if (current) setLoadError(e instanceof Error ? e.message : 'Could not load services.');
      })
      .finally(() => {
        if (current) setLoading(false);
      });
    return () => {
      current = false;
    };
  }, [serviceId, place, attempt, providerCode]);
  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const box = event.currentTarget.elements.namedItem('attachment') as HTMLInputElement | null;
    // Before anything is sent, so the request and its file go together.
    if ((box?.files?.[0]?.size ?? 0) > MAX_ATTACHMENT_BYTES) {
      setFileError('This file is over 8 MB. Choose a smaller one.');
      box?.focus();
      return;
    }
    setSaving(true);
    setError('');
    try {
      if (!definition) throw new Error('Choose a service.');
      let result;
      if (mode === 'package') {
        if (!offer || !slotId) throw new Error('Choose a provider package and available slot.');
        result = await mutateService('/bookings', {
          offeringId: offer.id,
          slotId,
          quantity,
          expectedPricePaise: offer.pricePaise,
          pincode: form.get('pincode'),
          address: form.get('address'),
          idempotencyKey: key.current,
        });
      } else {
        if (selected.length === 0) throw new Error('Choose at least one provider.');
        result = await mutateService('/requests', {
          idempotencyKey: (requestKeys.current[serviceId] ??= crypto.randomUUID()),
          serviceId,
          providerCodes: selected,
          brief: form.get('brief'),
          pincode: form.get('pincode'),
          address: form.get('address'),
          ...(form.get('preferredDate') ? { preferredDate: form.get('preferredDate') } : {}),
        });
        const file = form.get('attachment');
        if (file instanceof File && file.size) {
          setUploading('sending');
          const controller = new AbortController();
          sending.current = controller;
          // The request is already sent: a dropped connection here must not offer to send it again.
          try {
            await sendRequestFile(result.id, file, controller.signal);
          } catch (cause) {
            let why = 'The attachment could not upload. You can add a file from My requests.';
            if (controller.signal.aborted) {
              cancelled.current = true;
              setUploading('checking');
              why = {
                sent: 'The file was already sent.',
                cancelled: 'Upload cancelled. You can add a file from My requests.',
                unknown: 'Check My requests for the file before you add it again.',
              }[await settleRequestFile(result.id, [])];
            } else if (cause instanceof ApiError) {
              why = `${cause.message} You can add a file from My requests.`;
            }
            draft.clear();
            setDone(`Your request was saved. ${why}`);
            return;
          }
        }
      }
      draft.clear();
      setDone(
        mode === 'package'
          ? 'Booking requested. Your provider will confirm the appointment.'
          : 'Request sent to your selected providers. Compare their quotes in My requests.',
      );
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Could not send your request.';
      setError(message);
      setShowAlert((n) => n + 1);
      // A refused booking (repriced package, slot gone): show the packages as they are now.
      if (mode === 'package' && offer && e instanceof ApiError && e.status === 409) {
        const sentFor = serviceId;
        serviceOfferings(serviceId || undefined, providerCode ?? undefined)
          .then((fresh) => {
            if (shownService.current !== sentFor) return;
            setOffers(fresh);
            const now = fresh.find((o) => o.id === offer.id);
            if (now && now.pricePaise !== offer.pricePaise)
              setError(
                `This package now costs ${formatINR(now.pricePaise)} per ${now.unit}, not ${formatINR(offer.pricePaise)}. Check the new total and book again.`,
              );
          })
          .catch(() => {
            setError('');
            setLoadError(
              `${message} We could not load the current price; use Try again to reload.`,
            );
          });
      }
    } finally {
      setSaving(false);
      setUploading(false);
    }
  };
  const why =
    mode === 'package'
      ? !offer || !slotId
        ? 'Choose a package and a time slot to book.'
        : ''
      : selected.length === 0
        ? 'Choose at least one provider to send your request.'
        : '';
  if (definition?.niche === 'consultation')
    return (
      <Navigate
        replace
        to={
          providerCode
            ? `/services/experts/${encodeURIComponent(providerCode)}/book`
            : '/services/experts'
        }
      />
    );
  if (done)
    return (
      <div className="max-w-3xl mx-auto p-8">
        <h1 className="text-2xl font-bold">Your service request</h1>
        <p ref={doneRef} tabIndex={-1} role="status" className="my-5">
          {done}
        </p>
        <Link to="/services/workspace" className="text-primary font-bold">
          View requests and bookings →
        </Link>
      </div>
    );
  return (
    <div className="max-w-5xl mx-auto px-4 py-8 space-y-5">
      <Link to="/services" className="inline-flex min-h-11 items-center font-bold text-primary">
        ← All services
      </Link>
      <h1 className="font-heading text-3xl font-extrabold">Find the right help</h1>
      <p className="text-on-surface-variant">
        Choose a specialist, request a quote or book a package. Payments go directly to your
        provider.
      </p>
      {loadError ? (
        <div role="alert" className="p-4 border border-rose-200 rounded-xl">
          {loadError}{' '}
          <Button variant="ghost" onClick={() => retry((n) => n + 1)}>
            Try again
          </Button>
        </div>
      ) : null}
      <label className="block text-sm font-bold">
        Service
        <select
          className={fieldClass}
          value={serviceId}
          onChange={(e) => {
            const next = data?.services.find((s) => s.id === e.target.value);
            const chosen = people.find((p) => p.listingCode === providerCode);
            const keepProvider =
              chosen && chosen.category === next?.category ? chosen.listingCode : null;
            setSelected(keepProvider ? [keepProvider] : []);
            setOffering('');
            setSlot('');
            setError('');
            setParams({
              service: e.target.value,
              ...(keepProvider ? { provider: keepProvider } : {}),
            });
          }}
        >
          <option value="">Choose a service</option>
          {data?.services
            .filter((s) => s.niche !== 'consultation')
            .map((s) => (
              <option key={s.id} value={s.id}>
                {savedName(s.name)}
              </option>
            ))}
        </select>
      </label>
      {definition ? (
        <>
          <p>{definition.description}</p>
          <div className="flex flex-wrap gap-3">
            <Button
              variant={mode === 'quote' ? 'secondary' : 'outline'}
              onClick={() => setMode('quote')}
            >
              Request quotes
            </Button>
            <Button
              variant={mode === 'package' ? 'secondary' : 'outline'}
              onClick={() => setMode('package')}
            >
              Book a package
            </Button>
          </div>
          <form
            // Each way of asking has its own fields: a new form is filled from the draft again.
            key={mode}
            ref={draft.ref}
            onInput={draft.onInput}
            onSubmit={(e) => void submit(e)}
            className="grid gap-5 rounded-2xl bg-white border border-slate-200 p-5 md:p-8"
          >
            <fieldset>
              <legend className="text-lg font-bold mb-3">
                {mode === 'quote' ? 'Choose up to five providers' : 'Choose a package'}
              </legend>
              {loading ? (
                <p role="status">Loading providers and packages…</p>
              ) : mode === 'quote' ? (
                people.length ? (
                  people.map((p) => (
                    <label key={p.id} className="block border border-slate-200 rounded-xl p-4 mb-3">
                      <input
                        type="checkbox"
                        checked={selected.includes(p.listingCode)}
                        disabled={!selected.includes(p.listingCode) && selected.length >= 5}
                        onChange={(e) =>
                          setSelected((old) =>
                            e.target.checked
                              ? [...old, p.listingCode]
                              : old.filter((c) => c !== p.listingCode),
                          )
                        }
                      />{' '}
                      <span className="font-bold">{p.businessName}</span> ·{' '}
                      {[p.locality, p.city].filter(Boolean).join(', ')}{' '}
                      <Link
                        to={`/services/${p.listingCode}#contact`}
                        className="ml-3 inline-flex min-h-11 items-center text-primary"
                      >
                        Profile &amp; contact
                      </Link>
                    </label>
                  ))
                ) : (
                  <p role="status">
                    No providers in {placeLabel(place)} offer this service yet. Try another location
                    from the website header.
                  </p>
                )
              ) : offers.length ? (
                <>
                  <select
                    aria-label="Provider package"
                    className={fieldClass}
                    value={offeringId}
                    onChange={(e) => {
                      setOffering(e.target.value);
                      setSlot('');
                    }}
                  >
                    <option value="">Choose a provider package</option>
                    {offers.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.title} · {o.providerName} · {formatINR(o.pricePaise)} / {o.unit}
                      </option>
                    ))}
                  </select>
                  {offer ? (
                    <div className="mt-4 space-y-3">
                      <p>{offer.inclusions}</p>
                      <p className="text-sm">Serving pincodes: {offer.pincodes.join(', ')}</p>
                      <label className="block">
                        Units
                        <input
                          className={fieldClass}
                          type="number"
                          min="1"
                          max="100"
                          value={quantity}
                          onChange={(e) => setQuantity(Number(e.target.value))}
                          required
                        />
                      </label>
                      <label className="block">
                        Appointment
                        <select
                          className={fieldClass}
                          value={slotId}
                          onChange={(e) => setSlot(e.target.value)}
                          required
                        >
                          <option value="">Choose an available slot</option>
                          {offer.slots
                            .filter((s) => s.reserved < s.capacity)
                            .map((s) => (
                              <option key={s.id} value={s.id}>
                                {new Date(s.startsAt).toLocaleString()} —{' '}
                                {new Date(s.endsAt).toLocaleTimeString()}
                              </option>
                            ))}
                        </select>
                      </label>
                      <p className="font-bold">
                        Package total: {formatINR(offer.pricePaise * quantity)}
                      </p>
                      <p className="text-sm">
                        Extra work requires a quote you approve. The server confirms availability
                        and the total.
                      </p>
                    </div>
                  ) : null}
                </>
              ) : (
                <p role="status">
                  No provider packages are available yet. Request a quote instead.
                </p>
              )}
            </fieldset>
            {mode === 'quote' ? (
              <>
                <label className="block font-bold text-sm">
                  Describe the work
                  <textarea
                    name="brief"
                    minLength={10}
                    maxLength={4000}
                    required
                    className={fieldClass}
                  />
                </label>
                <label className="block text-sm">
                  Preferred date
                  <input
                    name="preferredDate"
                    type="date"
                    min={new Date().toISOString().slice(0, 10)}
                    className={fieldClass}
                  />
                </label>
                <label className="block text-sm">
                  Optional photo or brief (JPEG, PNG, WebP or PDF, up to 8 MB)
                  <input
                    name="attachment"
                    type="file"
                    accept="image/jpeg,image/png,image/webp,application/pdf"
                    className={fieldClass}
                    aria-invalid={fileError ? true : undefined}
                    aria-describedby={fileError ? 'request-file-error' : undefined}
                    onChange={() => setFileError('')}
                  />
                </label>
                {fileError ? (
                  <p id="request-file-error" role="alert" className="text-sm text-rose-800">
                    {fileError}
                  </p>
                ) : null}
              </>
            ) : null}
            <div className="grid md:grid-cols-2 gap-4">
              <label className="block text-sm font-bold">
                Service pincode
                <input
                  className={fieldClass}
                  name="pincode"
                  defaultValue={place.pincode}
                  pattern="[1-9][0-9]{5}"
                  maxLength={6}
                  required
                />
              </label>
              <label className="block text-sm font-bold">
                Service address
                <input
                  className={fieldClass}
                  name="address"
                  minLength={5}
                  maxLength={500}
                  required
                />
              </label>
            </div>
            <p className="text-sm text-on-surface-variant">
              Your exact address stays private until you accept a quote, or book a package.
            </p>
            {error ? (
              <div
                ref={alertRef}
                tabIndex={-1}
                role="alert"
                className="p-4 border border-rose-200 rounded-xl"
              >
                {error}
              </div>
            ) : null}
            {uploading ? (
              <p role="status">
                {uploading === 'sending' ? 'Uploading your file…' : 'Checking what was sent…'}
              </p>
            ) : null}
            {uploading === 'sending' ? (
              <CancelUpload onCancel={() => sending.current?.abort()} />
            ) : null}
            {why ? (
              <p id="request-why" className="text-sm text-on-surface-variant">
                {why}
              </p>
            ) : null}
            <Button
              type="submit"
              isLoading={saving}
              disabled={mode === 'package' ? !offer || !slotId : selected.length === 0}
              aria-describedby={why ? 'request-why' : undefined}
            >
              {mode === 'quote' ? 'Send request' : 'Request booking'}
            </Button>
          </form>
        </>
      ) : loading ? (
        <p role="status">Loading providers and packages…</p>
      ) : (
        <p>Choose the service you need to see local providers.</p>
      )}
    </div>
  );
}
