import { useEffect, useState } from 'react';
import type { DeliveryArea } from '@buybuild/contracts/types';
import { clearDeliveryArea, fetchDeliveryAreas, setDeliveryArea } from '../admin.api';
import { ApiError } from '../../../shared/api/problem';
import { formatINR } from '@buybuild/utils/formatters';

/**
 * Where we deliver, and what it costs.
 *
 * This screen used to be "Category & Locality Management": a tree of 142
 * invented categories, three Hyderabad neighbourhoods for a Hubballi business,
 * and a form that added rows to React state which vanished on refresh.
 *
 * The real thing underneath is geo.delivery_rates, which existed, was empty,
 * and which nothing read. Every order in India was charged a flat ₹250 and
 * every pincode was accepted, so a Srinagar address cost the same as one
 * across town. Categories are deliberately absent: they are an eight-value
 * database enum tied to GST rates, not something to edit through a console.
 */
const RUPEES_PER_PAISA = 100;

/** Paise from a rupee field, or null when the field is blank. */
function toPaise(rupees: string): number | null {
  const trimmed = rupees.trim();
  if (trimmed === '') return null;

  const amount = Number(trimmed);
  if (!Number.isFinite(amount) || amount < 0) return null;
  return Math.round(amount * RUPEES_PER_PAISA);
}

/** What is wrong with each field, by the id of its input. */
type FieldErrors = Partial<Record<'area-pincode' | 'area-fee' | 'area-free-above', string>>;

export function DeliveryAreasView() {
  const [areas, setAreas] = useState<DeliveryArea[] | null>(null);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [isSaving, setIsSaving] = useState(false);

  const [pincode, setPincode] = useState('');
  const [fee, setFee] = useState('');
  const [freeAbove, setFreeAbove] = useState('');
  const [isServiceable, setIsServiceable] = useState(true);

  const load = () =>
    fetchDeliveryAreas()
      .then((found) => {
        setAreas(found);
        setError('');
      })
      .catch((cause: unknown) =>
        setError(cause instanceof Error ? cause.message : 'Could not load delivery areas.'),
      );

  // Loads once on mount; `load` is also called by hand after each save.
  useEffect(() => {
    void load();
  }, []);

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();

    const baseFeePaise = toPaise(fee);
    const freeAbovePaise = toPaise(freeAbove);

    // In the order they are on the screen: the first one takes the focus.
    const problems: FieldErrors = {};
    if (!/^[1-9][0-9]{5}$/.test(pincode.trim())) {
      problems['area-pincode'] = 'Enter a six-digit pincode.';
    }
    if (baseFeePaise === null) problems['area-fee'] = 'Enter the delivery fee in rupees.';
    if (freeAbovePaise === null && freeAbove.trim() !== '') {
      problems['area-free-above'] = 'Enter an amount in rupees, or leave it blank.';
    }
    setFieldErrors(problems);
    // Kept while nothing has loaded: without it the page would say it is still loading.
    if (areas) setError('');
    const [first] = Object.keys(problems);
    if (first) document.getElementById(first)?.focus();
    if (first || baseFeePaise === null) return;

    setIsSaving(true);
    try {
      await setDeliveryArea(pincode.trim(), {
        baseFeePaise,
        freeAbovePaise,
        isServiceable,
      });
      setPincode('');
      setFee('');
      setFreeAbove('');
      setIsServiceable(true);
      await load();
    } catch (cause) {
      if (cause instanceof ApiError && cause.code === 'UNKNOWN_PINCODE') {
        setFieldErrors({ 'area-pincode': cause.message });
        document.getElementById('area-pincode')?.focus();
      } else {
        setError(cause instanceof Error ? cause.message : 'Could not save this delivery area.');
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleClear = async (area: DeliveryArea) => {
    try {
      await clearDeliveryArea(area.pincode);
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not remove this delivery area.');
    }
  };

  const clearProblem = (id: keyof FieldErrors) =>
    setFieldErrors((current) => ({ ...current, [id]: undefined }));

  /** What ties an input to the message under it. */
  const invalid = (id: keyof FieldErrors) =>
    fieldErrors[id] ? { 'aria-invalid': true, 'aria-describedby': `${id}-error` } : undefined;

  const problemUnder = (id: keyof FieldErrors) =>
    fieldErrors[id] && (
      <p id={`${id}-error`} role="alert" className="mt-1 text-xs font-bold text-rose-700">
        {fieldErrors[id]}
      </p>
    );

  return (
    <div className="space-y-6" data-testid="delivery-areas-view">
      <div className="border-b border-slate-200 pb-4">
        <h2 className="font-heading font-extrabold text-3xl text-slate-900 tracking-tight">
          Delivery areas
        </h2>
        <p className="text-xs text-slate-500 font-medium mt-1">
          A pincode listed here uses the fee you set. Anything not listed falls back to the
          default — {formatINR(25_000)} delivery, free above {formatINR(199_900)}.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 text-sm font-bold"
        >
          {error}
        </div>
      )}

      <form
        onSubmit={handleSave}
        className="bg-white p-5 rounded-2xl border border-slate-200/90 shadow-sm grid grid-cols-1 sm:grid-cols-4 gap-3 items-start"
      >
        <div>
          <label
            htmlFor="area-pincode"
            className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1"
          >
            Pincode
          </label>
          <input
            id="area-pincode"
            value={pincode}
            onChange={(event) => {
              setPincode(event.target.value);
              clearProblem('area-pincode');
            }}
            placeholder="580030"
            inputMode="numeric"
            {...invalid('area-pincode')}
            className="w-full bg-slate-50 border border-slate-200 aria-[invalid=true]:border-rose-500 rounded-xl px-3 py-2 text-xs font-semibold text-slate-800"
          />
          {problemUnder('area-pincode')}
        </div>

        <div>
          <label
            htmlFor="area-fee"
            className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1"
          >
            Delivery fee (₹)
          </label>
          <input
            id="area-fee"
            value={fee}
            onChange={(event) => {
              setFee(event.target.value);
              clearProblem('area-fee');
            }}
            placeholder="250"
            inputMode="decimal"
            {...invalid('area-fee')}
            className="w-full bg-slate-50 border border-slate-200 aria-[invalid=true]:border-rose-500 rounded-xl px-3 py-2 text-xs font-semibold text-slate-800"
          />
          {problemUnder('area-fee')}
        </div>

        <div>
          <label
            htmlFor="area-free-above"
            className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1"
          >
            Free above (₹, optional)
          </label>
          <input
            id="area-free-above"
            value={freeAbove}
            onChange={(event) => {
              setFreeAbove(event.target.value);
              clearProblem('area-free-above');
            }}
            placeholder="1999"
            inputMode="decimal"
            {...invalid('area-free-above')}
            className="w-full bg-slate-50 border border-slate-200 aria-[invalid=true]:border-rose-500 rounded-xl px-3 py-2 text-xs font-semibold text-slate-800"
          />
          {problemUnder('area-free-above')}
        </div>

        {/* Below the labels, level with the boxes. */}
        <div className="flex items-center gap-3 sm:pt-3.5">
          <label className="flex min-h-11 items-center gap-2 text-xs font-bold text-slate-700">
            <input
              type="checkbox"
              checked={isServiceable}
              onChange={(event) => setIsServiceable(event.target.checked)}
            />
            We deliver here
          </label>
          <button
            type="submit"
            disabled={isSaving}
            className="min-h-11 px-4 py-2 bg-brand-ink hover:bg-slate-950 disabled:opacity-60 text-white font-extrabold text-xs rounded-xl transition-colors cursor-pointer border-none shrink-0"
          >
            {isSaving ? 'Saving…' : 'Save area'}
          </button>
        </div>
      </form>

      {areas === null && !error && (
        <p role="status" className="py-16 text-center text-sm font-bold text-slate-500">
          Loading delivery areas…
        </p>
      )}

      {areas?.length === 0 && (
        <div className="py-16 text-center" data-testid="delivery-areas-empty">
          <p className="text-sm font-bold text-slate-700">No pincode overrides yet.</p>
          <p className="text-xs text-slate-500 mt-1">
            Every pincode in India is currently charged the default rate.
          </p>
        </div>
      )}

      {areas && areas.length > 0 && (
        <div className="overflow-x-auto bg-white rounded-2xl border border-slate-200/90 shadow-sm">
          <table className="w-full text-left text-xs">
            <thead className="text-[10px] uppercase tracking-wider text-slate-400 font-bold border-b border-slate-100">
              <tr>
                <th className="px-5 py-3">Pincode</th>
                <th className="px-5 py-3">Place</th>
                <th className="px-5 py-3">Fee</th>
                <th className="px-5 py-3">Free above</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {areas.map((area) => (
                <tr key={area.pincode}>
                  <td className="px-5 py-3 font-bold text-slate-900">{area.pincode}</td>
                  <td className="px-5 py-3 font-semibold text-slate-600">
                    {area.district}, {area.state}
                  </td>
                  <td className="px-5 py-3 font-bold text-slate-900">
                    {formatINR(area.baseFeePaise)}
                  </td>
                  <td className="px-5 py-3 font-semibold text-slate-600">
                    {area.freeAbovePaise === null ? 'Default' : formatINR(area.freeAbovePaise)}
                  </td>
                  <td className="px-5 py-3">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-black border ${
                        area.isServiceable
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          : 'bg-rose-50 text-rose-800 border-rose-200'
                      }`}
                    >
                      {area.isServiceable ? 'Delivering' : 'Not delivering'}
                    </span>
                  </td>
                  <td className="px-5 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => void handleClear(area)}
                      className="-my-2 inline-flex min-h-11 min-w-11 items-center justify-center text-[11px] font-bold text-slate-500 hover:text-rose-700 cursor-pointer bg-transparent border-none"
                    >
                      Reset to default
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
