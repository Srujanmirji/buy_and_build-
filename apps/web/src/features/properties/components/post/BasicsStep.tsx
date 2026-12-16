import { useState } from 'react';
import { Modal } from '@buybuild/ui/Modal';
import {
  CATEGORIES,
  LOCATED_IN_OPTIONS,
  MANDATE_OPTIONS,
  OCCUPANCY_OPTIONS,
  ROLE_OPTIONS,
  SUBTYPE_OPTIONS,
  TRANSACTION_OPTIONS,
  asksOccupancy,
  type Category,
  type OwnerListingDraft,
} from '@buybuild/utils/listing-form/post-property';
import { ReferralCodeInput } from '../../../../shared/components/ReferralCodeInput';
import { ChoiceGroup } from './PostFields';
import { categoryPatch, hasLaterAnswers, purposePatch, rolePatch, typePatch } from '@buybuild/utils/listing-form/post-basics';

/** The picture on each kind's card. */
const TYPE_ICONS = {
  apartment: 'building',
  independent_house: 'home',
  villa: 'crown',
  duplex: 'layers',
  penthouse: 'star',
  builder_floor: 'grid',
  serviced_apartment: 'key',
  farmhouse: 'sun',
  other_residential: 'home',
  commercial_office: 'briefcase',
  commercial_shop: 'cart',
  warehouse: 'box',
  industrial: 'crane',
  hospitality: 'star',
  other_commercial: 'building',
  plot: 'ruler',
  agricultural: 'sun',
  pg: 'users',
} as const;

export interface StepProps {
  draft: OwnerListingDraft;
  errors: Partial<Record<keyof OwnerListingDraft, string>>;
  update: (patch: Partial<OwnerListingDraft>) => void;
}

interface BasicsStepProps extends StepProps {
  /** A posted listing: who posted it and rent or sale are fixed, so they are shown, not asked. */
  isLocked?: boolean;
  /** The referral code was refused by the server; the page holds Continue until it is changed. */
  onReferralRejectedChange?: (isRejected: boolean) => void;
}

/** What a posted listing keeps for life, with the reason, in place of the questions. */
function LockedBasics({ draft }: { draft: OwnerListingDraft }) {
  const role = ROLE_OPTIONS.find((option) => option.value === draft.role)?.label ?? draft.role;
  const mandate = MANDATE_OPTIONS.find((option) => option.value === draft.agentMandate)?.label;
  return (
    <div className="property-post-locked" role="group" aria-labelledby="post-locked-heading">
      <h2 id="post-locked-heading">Fixed once posted</h2>
      <dl>
        <div>
          <dt>I am</dt>
          <dd>{mandate ? `${role}, ${mandate}` : role}</dd>
        </div>
        <div>
          <dt>You want to</dt>
          <dd>{draft.purpose === 'sale' ? 'Sell it' : 'Rent it out'}</dd>
        </div>
      </dl>
      <p className="property-post-hint">
        These stay as they were when you posted. To change them, post a new listing.
      </p>
    </div>
  );
}

/**
 * Who is posting and what it is: the only questions asked before signing in,
 * and the ones that decide which details come next.
 */
export function BasicsStep({ draft, errors, update, isLocked = false, onReferralRejectedChange }: BasicsStepProps) {
  const category = CATEGORIES.find((option) => option.id === draft.category) ?? CATEGORIES[0]!;
  // A sale cannot become a PG: picking one would turn it into a rental.
  const categories = CATEGORIES.filter((option) => !(isLocked && draft.purpose === 'sale' && option.id === 'pg'));
  // A change that reshapes the later steps waits here until the poster confirms it.
  const [pending, setPending] = useState<Partial<OwnerListingDraft> | null>(null);
  const change = (patch: Partial<OwnerListingDraft>) => (hasLaterAnswers(draft) ? setPending(patch) : update(patch));

  return (
    <>
      {isLocked ? <LockedBasics draft={draft} /> : null}

      {isLocked ? null : (
      <ChoiceGroup
        name="role"
        legend="I am"
        options={ROLE_OPTIONS}
        icons={{ owner: 'key', agent: 'briefcase', builder: 'crane' }}
        value={draft.role}
        onChange={(role) => update(rolePatch(role))}
        error={errors.role}
      />

      )}

      {!isLocked && draft.role === 'agent' ? (
        <ChoiceGroup
          name="agentMandate"
          legend="How you are listing it"
          options={MANDATE_OPTIONS}
          value={draft.agentMandate}
          onChange={(agentMandate) => update({ agentMandate })}
          error={errors.agentMandate}
        />
      ) : null}

      {!isLocked && (draft.role === 'agent' || draft.role === 'builder') ? (
        <p className="property-post-note" role="note">
          Listings from agents and builders go live once our team approves them, usually within a working day.
        </p>
      ) : null}

      {!isLocked && (draft.role === 'agent' || draft.role === 'builder') ? (
        draft.serverId ? (
          // The server draft keeps the code it started with, so it is shown, not asked again.
          draft.referralCode ? (
            <p className="property-post-hint">Referral code {draft.referralCode.toUpperCase()} is kept on this draft.</p>
          ) : null
        ) : (
          <>
            <ReferralCodeInput value={draft.referralCode} onChange={(referralCode) => update({ referralCode })} onRejectedChange={onReferralRejectedChange} />
            {errors.referralCode ? (
              <p className="property-post-error" role="alert">
                {errors.referralCode}
              </p>
            ) : null}
          </>
        )
      ) : null}

      {isLocked ? null : (
      <ChoiceGroup
        name="purpose"
        legend="You want to"
        options={[
          { value: 'rent', label: 'Rent it out' },
          { value: 'sale', label: 'Sell it' },
        ]}
        icons={{ rent: 'key', sale: 'tag' }}
        value={draft.purpose}
        // A PG is only ever rented, so selling one starts the type again.
        onChange={(purpose) => change(purposePatch(draft, purpose))}
      />
      )}

      <ChoiceGroup<Category>
        name="category"
        legend="Property type"
        options={categories.map((option) => ({ value: option.id, label: option.label }))}
        icons={{ residential: 'home', commercial: 'briefcase', plot: 'ruler', pg: 'users' }}
        value={draft.category}
        // A shop is not a kind of flat: changing the group clears the kind.
        onChange={(next) => change(categoryPatch(draft, next))}
      />

      {draft.category === 'pg' ? null : (
        <ChoiceGroup
          name="propertyType"
          legend={`What kind of ${category.label.toLowerCase()} property`}
          options={category.types}
          icons={TYPE_ICONS}
          value={draft.propertyType}
          // A new type takes new follow-up answers: an office is never "in a mall".
          onChange={(propertyType) => update(typePatch(propertyType))}
          error={errors.propertyType}
        />
      )}

      {SUBTYPE_OPTIONS[draft.propertyType] ? (
        <ChoiceGroup
          name="propertySubtype"
          legend={SUBTYPE_OPTIONS[draft.propertyType]!.legend}
          options={SUBTYPE_OPTIONS[draft.propertyType]!.options}
          value={draft.propertySubtype}
          onChange={(propertySubtype) => update({ propertySubtype })}
          error={errors.propertySubtype}
          // Asked of commercial space (stepErrors); a plot's kind stays optional.
          optional={draft.category !== 'commercial'}
        />
      ) : null}

      {draft.propertyType === 'commercial_shop' ? (
        <ChoiceGroup
          name="locatedIn"
          legend="Your shop is located inside"
          options={LOCATED_IN_OPTIONS}
          value={draft.locatedIn}
          onChange={(locatedIn) => update({ locatedIn })}
          optional
        />
      ) : null}

      {draft.purpose === 'sale' ? (
        <ChoiceGroup
          name="transactionType"
          legend="New or resale?"
          options={TRANSACTION_OPTIONS}
          value={draft.transactionType}
          onChange={(transactionType) => update({ transactionType })}
          optional
        />
      ) : null}

      {asksOccupancy(draft) ? (
        <ChoiceGroup
          name="occupancy"
          legend="You are renting out"
          options={OCCUPANCY_OPTIONS}
          value={draft.occupancy}
          onChange={(occupancy) => update({ occupancy })}
          optional
        />
      ) : null}

      <Modal isOpen={pending !== null} onClose={() => setPending(null)} title="Change what you are listing?">
        <p className="property-post-lead">
          The later steps ask different questions for this. Answers that no longer fit will not be sent; everything else
          stays as you left it.
        </p>
        <div className="property-post-actions">
          <button type="button" className="property-outline-button" onClick={() => setPending(null)}>
            Keep it as it was
          </button>
          <button
            type="button"
            className="property-primary-button"
            onClick={() => {
              if (pending) update(pending);
              setPending(null);
            }}
          >
            Change it
          </button>
        </div>
      </Modal>
    </>
  );
}
