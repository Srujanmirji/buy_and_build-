import type { PostStep } from '@buybuild/utils/listing-form/post-property';
import {
  HELD_DOC_OPTIONS,
  KHATA_OPTIONS,
  SHOWN_BY_OPTIONS,
  VISIT_DAY_OPTIONS,
  asksKhata,
  asksPapers,
  asksReraApproval,
  asksShowing,
} from '@buybuild/utils/listing-form/post-review';
import { phoneText } from '@buybuild/utils/listing-form/post-inputs';
import type { StepProps } from './BasicsStep';
import { CheckGroup, ChoiceGroup, TextField } from './PostFields';

interface ReviewStepProps extends StepProps {
  /** Each earlier step with what it said, to check before posting. */
  earlier: ReadonlyArray<{ step: PostStep; title: string; summary: string }>;
  onEdit: (step: PostStep) => void;
  isSending: boolean;
}

const YES_NO = [
  { value: 'yes', label: 'Yes' },
  { value: 'no', label: 'No' },
] as const;

/**
 * The last step: when buyers may visit, the papers the owner holds, an owner's
 * own choices, then everything said so far with a way back to each part.
 * Every question here is optional; each is asked only where the listing type has it.
 */
export function ReviewStep({ draft, errors, update, earlier, onEdit, isSending }: ReviewStepProps) {
  const isShown = asksShowing(draft);
  const hasPapers = asksPapers(draft) || asksReraApproval(draft);

  return (
    <>
      <h2 className="property-post-subhead">Visits</h2>
      <ChoiceGroup
        name="visitDays"
        legend="When can people visit?"
        options={VISIT_DAY_OPTIONS}
        value={draft.visitDays}
        onChange={(visitDays) => update({ visitDays })}
        error={errors.visitDays}
        optional
      />
      {draft.visitDays !== '' ? (
        <>
          <div className="property-post-field">
            <label className="property-post-check">
              <input
                type="checkbox"
                checked={draft.visitAllDay}
                onChange={(event) => update({ visitAllDay: event.target.checked })}
              />
              <span>Any time of day</span>
            </label>
          </div>
          {draft.visitAllDay ? null : (
            <div className="property-post-row">
              <TextField
                id="post-visit-from"
                label="From"
                type="time"
                value={draft.visitFrom}
                onChange={(visitFrom) => update({ visitFrom })}
                error={errors.visitFrom}
              />
              <TextField
                id="post-visit-to"
                label="To"
                type="time"
                value={draft.visitTo}
                onChange={(visitTo) => update({ visitTo })}
                error={errors.visitTo}
              />
            </div>
          )}
          <button
            type="button"
            className="property-post-textlink"
            onClick={() => update({ visitDays: '', visitAllDay: true, visitFrom: '', visitTo: '' })}
          >
            Clear visit times
          </button>
        </>
      ) : null}

      {isShown ? (
        <>
          <ChoiceGroup
            name="shownBy"
            legend="Who will show it?"
            options={SHOWN_BY_OPTIONS}
            value={draft.shownBy}
            onChange={(shownBy) => update({ shownBy })}
            error={errors.shownBy}
            optional
          />
          <TextField
            id="post-secondary-phone"
            label="Second contact number"
            type="tel"
            inputMode="numeric"
            autoComplete="off"
            prefix="+91"
            value={draft.secondaryPhone}
            onChange={(text) => update({ secondaryPhone: phoneText(text) })}
            hint="Buyers get it only when they unlock your contact, with your main number. It is never shown on the listing."
            error={errors.secondaryPhone}
            optional
          />
        </>
      ) : null}

      {hasPapers ? (
        <>
          <h2 className="property-post-subhead">Papers</h2>
          <p className="property-post-note">
            Buyers see this as your own statement. We do not check these documents.
          </p>
          {asksPapers(draft) ? (
            <CheckGroup
              name="heldDocs"
              legend="Documents I have"
              options={HELD_DOC_OPTIONS}
              values={draft.heldDocs}
              onChange={(heldDocs) => update({ heldDocs })}
            />
          ) : null}
          {asksKhata(draft) ? (
            <ChoiceGroup
              name="khata"
              legend="The property's khata"
              options={KHATA_OPTIONS}
              value={draft.khata}
              onChange={(khata) => update({ khata })}
              optional
            />
          ) : null}
          {asksReraApproval(draft) ? (
            <ChoiceGroup
              name="reraApproved"
              legend="Is the layout RERA approved?"
              options={YES_NO}
              value={draft.reraApproved}
              onChange={(reraApproved) => update({ reraApproved })}
              optional
            />
          ) : null}
        </>
      ) : null}

      {draft.role === 'owner' ? (
        <>
          <h2 className="property-post-subhead">Your choices</h2>
          <div className="property-post-field">
            <label className="property-post-check">
              <input
                type="checkbox"
                checked={draft.isExclusive}
                onChange={(event) => update({ isExclusive: event.target.checked })}
                aria-describedby="post-exclusive-hint"
              />
              <span>I&apos;m listing this only on Buy N Build</span>
            </label>
            <p id="post-exclusive-hint" className="property-post-hint">
              Only our team sees this.
            </p>
          </div>
          <div className="property-post-field">
            <label className="property-post-check">
              <input
                type="checkbox"
                checked={!draft.noBrokerResponses}
                onChange={(event) => update({ noBrokerResponses: !event.target.checked })}
                aria-describedby="post-agents-hint"
              />
              <span>Agents may contact me</span>
            </label>
            <p id="post-agents-hint" className="property-post-hint">
              Untick to stop agents and builders from getting your number. Buyers see that you prefer no agents.
            </p>
          </div>
        </>
      ) : null}

      <h2 className="property-post-subhead">Check your listing</h2>
      <dl className="property-post-recap">
        {earlier.map(({ step, title, summary }) => (
          <div key={step}>
            <dt>{title}</dt>
            {/* Not every step reads back as a line (amenities does not): then the title alone. */}
            {summary ? <dd>{summary}</dd> : null}
            <dd>
              <button type="button" className="property-post-textlink" disabled={isSending} onClick={() => onEdit(step)}>
                {/* The step list beside the form has "Edit <title>" too: a distinct name for screen readers. */}
                Edit <span className="sr-only">{title}, from the summary</span>
              </button>
            </dd>
          </div>
        ))}
      </dl>
    </>
  );
}
