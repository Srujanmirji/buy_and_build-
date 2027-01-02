import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { asksBedroomsFor, asksFurnishingFor } from '@buybuild/utils/listing-form/post-property';
import type { MyBuyerRequirement } from '@buybuild/contracts/types';
import { ApiError } from '../../../../shared/api/problem';
import { ChoiceGroup, CheckGroup, TextArea, TextField } from '../post/PostFields';
import {
  FURNISHING_OPTIONS,
  NOTE_MAX,
  POSSESSION_OPTIONS,
  REQUIREMENT_TYPE_OPTIONS,
  SEARCH_BEDROOM_OPTIONS,
  bandsFor,
  intentPatch,
  requirementErrors,
  type RequirementDraft,
  type RequirementErrors,
} from '../../requirement-form';
import { loadRequirementDraft, saveRequirementDraft } from '../../requirement-draft-storage';
import { LeaveGuard } from '../../../../shared/components/LeaveGuard';

const INTENT_OPTIONS = [
  { value: 'buy', label: 'Buy' },
  { value: 'rent', label: 'Rent' },
] as const;

const CONTACT_OPTIONS = [
  { value: 'in_app', label: 'Keep my number private' },
  { value: 'share_phone', label: 'Share my number with people who respond' },
] as const;

interface RequirementFormProps {
  initial: RequirementDraft;
  /** Present when editing: the API cannot take a saved budget or area away, and the form says so. */
  saved?: MyBuyerRequirement;
  submitLabel: string;
  busyLabel: string;
  /** Resolves when it worked; throws to show the reason. */
  onSubmit: (draft: RequirementDraft) => Promise<void>;
  /** A new requirement: what is typed comes back after a refresh. */
  keepsDraft?: boolean;
}

/**
 * Every answer the requirement API takes, in the post-property form's own
 * controls. Nothing is sent until the visitor presses the button; signing in,
 * when needed, is the caller's to ask for inside `onSubmit`.
 */
export function RequirementForm({ initial, saved, submitLabel, busyLabel, onSubmit, keepsDraft = false }: RequirementFormProps) {
  const [draft, setDraft] = useState(initial);
  const [start] = useState(() => JSON.stringify(initial));
  /** Only an edit: a new requirement is kept as a draft. */
  const hasUnsaved = saved !== undefined && JSON.stringify(draft) !== start;
  const [errors, setErrors] = useState<RequirementErrors>({});
  const [attempt, setAttempt] = useState(0);
  const [isSending, setIsSending] = useState(false);
  const [failure, setFailure] = useState<{ message: string; isCap: boolean } | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const sendingRef = useRef(false);

  // After the first render: the server has no kept draft, and the two must agree.
  useEffect(() => {
    const kept = keepsDraft ? loadRequirementDraft() : null;
    if (kept) setDraft(kept);
  }, [keepsDraft]);
  useEffect(() => {
    if (keepsDraft && draft !== initial) saveRequirementDraft(draft);
    // `initial` only says whether anything was typed yet.
  }, [draft, keepsDraft]);

  const update = (patch: Partial<RequirementDraft>) => setDraft((current) => ({ ...current, ...patch }));
  const isBuying = draft.intent === 'buy';
  const bands = bandsFor(draft);

  // After a refused submit, put the keyboard on the first thing to fix.
  useEffect(() => {
    if (attempt === 0) return;
    const target = form.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
    (target?.matches('fieldset') ? target.querySelector<HTMLElement>('input') : target)?.focus();
  }, [attempt]);

  const submit = async () => {
    if (sendingRef.current) return;
    const found = requirementErrors(draft, saved);
    setErrors(found);
    setFailure(null);
    if (Object.keys(found).length > 0) {
      setAttempt((count) => count + 1);
      return;
    }
    sendingRef.current = true;
    setIsSending(true);
    try {
      await onSubmit(draft);
    } catch (cause: unknown) {
      setFailure({
        message: cause instanceof Error ? cause.message : 'Something went wrong. Please try again.',
        isCap: cause instanceof ApiError && cause.code === 'TOO_MANY_REQUIREMENTS',
      });
    } finally {
      sendingRef.current = false;
      setIsSending(false);
    }
  };

  const problems = Object.values(errors);

  return (
    <form
      ref={form}
      className="property-post-card"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      {hasUnsaved ? <LeaveGuard isLeaving={() => sendingRef.current} /> : null}
      {problems.length > 0 ? (
        <p className="property-post-error property-post-submit-error" role="alert">
          {problems.length === 1 ? 'One answer needs fixing below.' : `${problems.length} answers need fixing below.`}
        </p>
      ) : null}

      <ChoiceGroup
        name="intent"
        legend="I want to"
        options={INTENT_OPTIONS}
        value={draft.intent}
        onChange={(intent) => update(intentPatch(intent))}
        error={errors.intent}
      />

      <CheckGroup
        name="propertyTypes"
        legend="Kind of property"
        options={REQUIREMENT_TYPE_OPTIONS}
        values={draft.propertyTypes}
        onChange={(propertyTypes) => update({ propertyTypes })}
        hint="Choose every kind you would consider."
        isRequired
        error={errors.propertyTypes}
      />

      <TextField
        id="requirement-city"
        label="City"
        value={draft.city}
        onChange={(city) => update({ city })}
        autoComplete="address-level2"
        maxLength={120}
        error={errors.city}
      />
      <TextField
        id="requirement-localities"
        label="Localities"
        optional
        value={draft.localities}
        onChange={(localities) => update({ localities })}
        hint="Separate up to 10 with commas, for example Whitefield, Indiranagar."
        error={errors.localities}
      />

      {draft.intent ? (
        <div className="property-post-field">
          <label htmlFor="requirement-budget">
            {draft.intent === 'rent' ? 'Monthly budget' : 'Budget'}
            <span className="property-post-optional"> (optional)</span>
          </label>
          <select
            id="requirement-budget"
            value={draft.budgetBand}
            aria-invalid={errors.budgetBand ? true : undefined}
            aria-describedby={errors.budgetBand ? 'requirement-budget-error' : undefined}
            onChange={(event) => update({ budgetBand: event.target.value })}
          >
            {bands.map((band) => (
              <option key={band.id} value={band.id}>
                {band.id === 'all' ? 'No budget set' : band.label}
              </option>
            ))}
          </select>
          {errors.budgetBand ? (
            <p id="requirement-budget-error" className="property-post-error">
              {errors.budgetBand}
            </p>
          ) : null}
        </div>
      ) : null}

      <div className="property-post-row">
        <TextField
          id="requirement-area-min"
          label="Smallest area (sq ft)"
          optional
          inputMode="numeric"
          value={draft.areaMin}
          onChange={(areaMin) => update({ areaMin })}
          error={errors.areaMin}
        />
        <TextField
          id="requirement-area-max"
          label="Largest area (sq ft)"
          optional
          inputMode="numeric"
          value={draft.areaMax}
          onChange={(areaMax) => update({ areaMax })}
          error={errors.areaMax}
        />
      </div>

      {asksBedroomsFor(draft.propertyTypes) ? (
        <CheckGroup
          name="bedrooms"
          legend="Bedrooms"
          options={SEARCH_BEDROOM_OPTIONS}
          values={draft.bedrooms}
          onChange={(bedrooms) => update({ bedrooms })}
        />
      ) : null}
      {asksFurnishingFor(draft.propertyTypes) ? (
        <CheckGroup
          name="furnishing"
          legend="Furnishing"
          options={FURNISHING_OPTIONS}
          values={draft.furnishing}
          onChange={(furnishing) => update({ furnishing })}
        />
      ) : null}

      {isBuying ? (
        <ChoiceGroup
          name="possession"
          legend="Possession"
          optional
          options={POSSESSION_OPTIONS}
          value={draft.possession as (typeof POSSESSION_OPTIONS)[number]['value'] | ''}
          onChange={(possession) => update({ possession })}
        />
      ) : null}

      <TextArea
        id="requirement-note"
        label="Anything else"
        optional
        rows={4}
        maxLength={NOTE_MAX}
        value={draft.note}
        onChange={(note) => update({ note })}
        error={errors.note}
      />
      <p className="property-post-hint">
        Phone numbers, emails and links typed here are removed. People reach you the way you choose below.
      </p>

      <ChoiceGroup
        name="contactPreference"
        legend="How people reach you"
        options={CONTACT_OPTIONS}
        value={draft.contactPreference}
        onChange={(contactPreference) => update({ contactPreference })}
      />
      <p className="property-post-note" role="note">
        {draft.contactPreference === 'share_phone'
          ? 'Your number goes only to an approved agent, builder or owner who responds. It is never shown on the requirement.'
          : 'Your number stays private. Each response appears under My requirements with the responder’s name and message, and we notify you. There is no reply from here, so use the listing a responder quotes to reach them.'}
      </p>

      {saved ? (
        <p className="property-post-hint">
          A saved budget or area can be changed but not removed. To drop one, delete this requirement and post it again.
        </p>
      ) : null}

      {failure ? (
        <p className="property-post-error property-post-submit-error" role="alert">
          {failure.message}{' '}
          {failure.isCap ? <Link to="/properties/requirements/mine">Manage my requirements</Link> : null}
        </p>
      ) : null}

      <div className="property-post-actions">
        <button
          type="submit"
          className="property-primary-button"
          disabled={isSending}
          aria-disabled={isSending}
        >
          {isSending ? busyLabel : submitLabel}
        </button>
      </div>
    </form>
  );
}
