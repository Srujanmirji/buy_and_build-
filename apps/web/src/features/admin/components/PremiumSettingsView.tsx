import { useEffect, useState } from 'react';
import type { AdminPremium } from '@buybuild/contracts/types';
import { fetchAdminPremium, saveAdminPremium } from '../admin.api';
import { formatINR } from '@buybuild/utils/formatters';

/**
 * What membership costs, and whether it is on sale at all.
 *
 * ₹499/month was typed into four components by hand while the business was
 * giving membership away for three months. Changing the price meant a deploy,
 * and switching it off was not possible at all.
 */
const RUPEES_PER_PAISA = 100;
/** The range the server and the database hold the allowance to. */
const MIN_MONTHLY_REVEALS = 1;
const MAX_MONTHLY_REVEALS = 1000;

/** What is wrong with each field, by the id of its input. */
type FieldErrors = Partial<
  Record<
    | 'premium-price'
    | 'premium-free-months'
    | 'premium-monthly-reveals'
    | 'premium-member-reveals'
    | 'premium-owner-price',
    string
  >
>;

const isPrice = (rupees: number) => Number.isFinite(rupees) && rupees > 0;
/** A blank box reads as 0, which is under the minimum. */
const isRevealCount = (count: number) =>
  Number.isInteger(count) && count >= MIN_MONTHLY_REVEALS && count <= MAX_MONTHLY_REVEALS;

export function PremiumSettingsView() {
  const [saved, setSaved] = useState<AdminPremium | null>(null);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const [isEnabled, setIsEnabled] = useState(true);
  const [priceRupees, setPriceRupees] = useState('');
  const [freeTrialMonths, setFreeTrialMonths] = useState('');
  const [monthlyReveals, setMonthlyReveals] = useState('');
  const [memberReveals, setMemberReveals] = useState('');
  const [isBillingEnabled, setIsBillingEnabled] = useState(false);
  const [ownerPriceRupees, setOwnerPriceRupees] = useState('');
  const [isOwnerBillingEnabled, setIsOwnerBillingEnabled] = useState(false);

  const adopt = (settings: AdminPremium) => {
    setSaved(settings);
    setIsEnabled(settings.isEnabled);
    setPriceRupees(String(settings.pricePaise / RUPEES_PER_PAISA));
    setFreeTrialMonths(String(settings.freeTrialMonths));
    setMonthlyReveals(String(settings.freeMonthlyReveals));
    setMemberReveals(String(settings.memberMonthlyReveals));
    setIsBillingEnabled(settings.isBillingEnabled);
    setOwnerPriceRupees(String(settings.ownerPricePaise / RUPEES_PER_PAISA));
    setIsOwnerBillingEnabled(settings.isOwnerBillingEnabled);
  };

  useEffect(() => {
    let isCurrent = true;
    fetchAdminPremium()
      .then((settings) => isCurrent && adopt(settings))
      .catch(
        (cause: unknown) =>
          isCurrent &&
          setError(cause instanceof Error ? cause.message : 'Could not load membership settings.'),
      );
    return () => {
      isCurrent = false;
    };
  }, []);

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    setMessage('');

    const rupees = Number(priceRupees.trim());
    const months = Number(freeTrialMonths.trim());
    const reveals = Number(monthlyReveals.trim());
    const memberCount = Number(memberReveals.trim());
    const ownerRupees = Number(ownerPriceRupees.trim());

    // In the order they are on the screen: the first one takes the focus.
    const problems: FieldErrors = {};
    if (!isPrice(rupees)) problems['premium-price'] = 'Enter the monthly price in rupees.';
    if (!Number.isInteger(months) || months < 0) {
      problems['premium-free-months'] = 'Free months must be a whole number, or zero.';
    }
    if (!isRevealCount(reveals)) {
      problems['premium-monthly-reveals'] =
        'Contact reveals a month must be a whole number between 1 and 1,000.';
    }
    if (!isRevealCount(memberCount)) {
      problems['premium-member-reveals'] =
        'Contact reveals a month for members must be a whole number between 1 and 1,000.';
    }
    if (!isPrice(ownerRupees)) {
      problems['premium-owner-price'] = 'Enter the owner plan’s monthly price in rupees.';
    }
    setFieldErrors(problems);
    // Kept while nothing has loaded: without it the page would say it is still loading.
    if (saved) setError('');
    const [first] = Object.keys(problems);
    if (first) {
      document.getElementById(first)?.focus();
      return;
    }

    const pricePaise = Math.round(rupees * RUPEES_PER_PAISA);
    const willNotify = saved !== null && pricePaise !== saved.pricePaise;

    setIsSaving(true);
    try {
      const next = await saveAdminPremium({
        isEnabled,
        pricePaise,
        freeTrialMonths: months,
        freeMonthlyReveals: reveals,
        memberMonthlyReveals: memberCount,
        isBillingEnabled,
        isOwnerBillingEnabled,
        ownerPricePaise: Math.round(ownerRupees * RUPEES_PER_PAISA),
      });
      adopt(next);
      setError('');
      setMessage(
        willNotify
          ? 'Saved. Members will see a notice about the new price next time they visit.'
          : 'Saved.',
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save membership settings.');
    } finally {
      setIsSaving(false);
    }
  };

  const clearProblem = (id: keyof FieldErrors) =>
    setFieldErrors((current) => ({ ...current, [id]: undefined }));

  /** What ties an input to the message under it, after any help it already has. */
  const describe = (id: keyof FieldErrors, helpId?: string) => ({
    'aria-invalid': fieldErrors[id] ? true : undefined,
    'aria-describedby':
      [helpId, fieldErrors[id] && `${id}-error`].filter(Boolean).join(' ') || undefined,
  });

  const problemUnder = (id: keyof FieldErrors) =>
    fieldErrors[id] && (
      <p id={`${id}-error`} role="alert" className="mt-1 text-xs font-bold text-rose-700">
        {fieldErrors[id]}
      </p>
    );

  return (
    <div className="space-y-6" data-testid="premium-settings-view">
      <div className="border-b border-slate-200 pb-4">
        <h2 className="font-heading font-extrabold text-3xl text-slate-900 tracking-tight">
          Premium membership
        </h2>
        <p className="text-xs text-slate-500 font-medium mt-1">
          Switching membership off hides the home banner, the header button, the account link and
          the footer link. The /premium page stays up and says Premium isn’t on offer.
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

      {message && (
        <div
          role="status"
          className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-sm font-bold"
        >
          {message}
        </div>
      )}

      {saved === null && !error ? (
        <p role="status" className="py-16 text-center text-sm font-bold text-slate-500">
          Loading membership settings…
        </p>
      ) : (
        <form
          onSubmit={handleSave}
          className="bg-white p-6 rounded-2xl border border-slate-200/90 shadow-sm space-y-5 max-w-2xl"
        >
          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={isEnabled}
              onChange={(event) => setIsEnabled(event.target.checked)}
              className="mt-1"
            />
            <span>
              <span className="block text-sm font-extrabold text-slate-900">
                Sell premium membership
              </span>
              <span className="block text-xs text-slate-500 font-medium mt-0.5">
                Unticked, nothing about premium appears anywhere on the website.
              </span>
            </span>
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="premium-price"
                className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1"
              >
                Price per month (₹)
              </label>
              <input
                id="premium-price"
                value={priceRupees}
                onChange={(event) => {
                  setPriceRupees(event.target.value);
                  clearProblem('premium-price');
                }}
                inputMode="decimal"
                placeholder="499"
                {...describe('premium-price')}
                className="w-full bg-slate-50 border border-slate-200 aria-[invalid=true]:border-rose-500 rounded-xl px-3 py-2 text-sm font-bold text-slate-800"
              />
              {problemUnder('premium-price')}
            </div>

            <div>
              <label
                htmlFor="premium-free-months"
                className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1"
              >
                Free months for new members
              </label>
              <input
                id="premium-free-months"
                value={freeTrialMonths}
                onChange={(event) => {
                  setFreeTrialMonths(event.target.value);
                  clearProblem('premium-free-months');
                }}
                inputMode="numeric"
                placeholder="3"
                {...describe('premium-free-months')}
                className="w-full bg-slate-50 border border-slate-200 aria-[invalid=true]:border-rose-500 rounded-xl px-3 py-2 text-sm font-bold text-slate-800"
              />
              {problemUnder('premium-free-months')}
            </div>
          </div>

          <div>
            <label
              htmlFor="premium-monthly-reveals"
              className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1"
            >
              Contact reveals per account per month
            </label>
            <input
              id="premium-monthly-reveals"
              value={monthlyReveals}
              onChange={(event) => {
                setMonthlyReveals(event.target.value);
                clearProblem('premium-monthly-reveals');
              }}
              inputMode="numeric"
              placeholder="5"
              {...describe('premium-monthly-reveals', 'premium-monthly-reveals-help')}
              className="w-full sm:w-1/2 bg-slate-50 border border-slate-200 aria-[invalid=true]:border-rose-500 rounded-xl px-3 py-2 text-sm font-bold text-slate-800"
            />
            {problemUnder('premium-monthly-reveals')}
            <p id="premium-monthly-reveals-help" className="text-xs text-slate-500 font-medium mt-1">
              Owner phone numbers every account can see a month, free. Applies at once, whether or
              not membership is on sale. Lowering it takes back nothing already revealed.
            </p>
          </div>

          <div>
            <label
              htmlFor="premium-member-reveals"
              className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1"
            >
              Contact reveals per paying member per month
            </label>
            <input
              id="premium-member-reveals"
              value={memberReveals}
              onChange={(event) => {
                setMemberReveals(event.target.value);
                clearProblem('premium-member-reveals');
              }}
              inputMode="numeric"
              placeholder="50"
              {...describe('premium-member-reveals')}
              className="w-full sm:w-1/2 bg-slate-50 border border-slate-200 aria-[invalid=true]:border-rose-500 rounded-xl px-3 py-2 text-sm font-bold text-slate-800"
            />
            {problemUnder('premium-member-reveals')}
          </div>

          <label className="flex items-start gap-3 cursor-pointer rounded-xl border border-amber-200 bg-amber-50 p-3">
            <input
              type="checkbox"
              checked={isBillingEnabled}
              onChange={(event) => setIsBillingEnabled(event.target.checked)}
              className="mt-1"
            />
            <span>
              <span className="block text-sm font-extrabold text-slate-900">
                Charge for membership
              </span>
              <span className="block text-xs text-slate-600 font-medium mt-0.5">
                Unticked, the price is shown as free during launch and nobody can buy. Ticked,
                signed-in visitors can subscribe and Cashfree charges them every month. Only tick it
                once the Terms cover renewals and cancellation.
              </span>
            </span>
          </label>

          <div>
            <label
              htmlFor="premium-owner-price"
              className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1"
            >
              Owner plan price per month (₹)
            </label>
            <input
              id="premium-owner-price"
              value={ownerPriceRupees}
              onChange={(event) => {
                setOwnerPriceRupees(event.target.value);
                clearProblem('premium-owner-price');
              }}
              inputMode="decimal"
              {...describe('premium-owner-price')}
              className="w-full sm:w-1/2 bg-slate-50 border border-slate-200 aria-[invalid=true]:border-rose-500 rounded-xl px-3 py-2 text-sm font-bold text-slate-800"
            />
            {problemUnder('premium-owner-price')}
          </div>

          <label className="flex items-start gap-3 cursor-pointer rounded-xl border border-amber-200 bg-amber-50 p-3">
            <input
              type="checkbox"
              checked={isOwnerBillingEnabled}
              onChange={(event) => setIsOwnerBillingEnabled(event.target.checked)}
              className="mt-1"
            />
            <span>
              <span className="block text-sm font-extrabold text-slate-900">
                Charge owners for the owner plan
              </span>
              <span className="block text-xs text-slate-600 font-medium mt-0.5">
                Unticked, nobody can buy it. Ticked, owners who subscribe are charged every month
                through Cashfree, and everyone who asks for their number gets it without spending
                a reveal. Same Terms and GST conditions as membership.
              </span>
            </span>
          </label>

          <p className="text-xs text-slate-500 font-medium">
            Changing the price shows every signed-in member a notice saying what it changed from.
            Saving the same price again does not.
          </p>

          <div className="flex items-center gap-4 pt-1 border-t border-slate-100">
            <button
              type="submit"
              disabled={isSaving}
              className="mt-4 min-h-11 px-5 py-2.5 bg-brand-ink hover:bg-slate-950 disabled:opacity-60 text-white font-extrabold text-xs rounded-xl transition-colors cursor-pointer border-none"
            >
              {isSaving ? 'Saving…' : 'Save membership settings'}
            </button>

            {saved?.priceChangedAt && saved.previousPricePaise !== null && (
              <p className="mt-4 text-[11px] font-semibold text-slate-500">
                Last change: {formatINR(saved.previousPricePaise)} →{' '}
                {formatINR(saved.pricePaise)} on{' '}
                {new Date(saved.priceChangedAt).toLocaleDateString('en-IN')}
              </p>
            )}
          </div>
        </form>
      )}
    </div>
  );
}
