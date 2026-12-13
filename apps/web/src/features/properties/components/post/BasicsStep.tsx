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
import { ChoiceGroup } from './PostFields';
import { unitForCategory } from '@buybuild/utils/listing-form/post-terms';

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

/** Answers from later steps that a change of purpose or category would turn into different questions. */
function hasLaterAnswers(draft: OwnerListingDraft): boolean {
  return [draft.price, draft.area, draft.bedrooms, draft.title].some((value) => value.trim() !== '') ||
    draft.pgRooms.length > 0 ||
    draft.amenities.length > 0 ||
    draft.otherRooms.length > 0 ||
    draft.overlooking.length > 0;
}

/**
 * Who is posting and what it is: the only questions asked before signing in,
 * and the ones that decide which details come next.
 */
export function BasicsStep({ draft, errors, update }: StepProps) {
  const category = CATEGORIES.find((option) => option.id === draft.category) ?? CATEGORIES[0]!;
  // A change that reshapes the later steps waits here until the poster confirms it.
  const [pending, setPending] = useState<Partial<OwnerListingDraft> | null>(null);
  const change = (patch: Partial<OwnerListingDraft>) => (hasLaterAnswers(draft) ? setPending(patch) : update(patch));

  return (
    <>
      <ChoiceGroup
        name="role"
        legend="I am"
        options={ROLE_OPTIONS}
        icons={{ owner: 'key', agent: 'briefcase', builder: 'crane' }}
        value={draft.role}
        onChange={(role) => update(role === 'agent' ? { role } : { role, agentMandate: '' })}
        error={errors.role}
      />

      {draft.role === 'agent' ? (
        <ChoiceGroup
          name="agentMandate"
          legend="How you are listing it"
          options={MANDATE_OPTIONS}
          value={draft.agentMandate}
          onChange={(agentMandate) => update({ agentMandate })}
          error={errors.agentMandate}
        />
      ) : null}

      {draft.role === 'agent' || draft.role === 'builder' ? (
        <p className="property-post-note" role="note">
          Listings from agents and builders go live once our team approves them, usually within a working day.
        </p>
      ) : null}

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
        onChange={(purpose) =>
          change(
            purpose === 'sale' && draft.category === 'pg'
              ? { purpose, category: 'residential', propertyType: '', occupancy: '' }
              : purpose === 'sale'
                ? { purpose, occupancy: '' }
                : { purpose, transactionType: '' },
          )
        }
      />

      <ChoiceGroup<Category>
        name="category"
        legend="Property type"
        options={CATEGORIES.map((option) => ({ value: option.id, label: option.label }))}
        icons={{ residential: 'home', commercial: 'briefcase', plot: 'ruler', pg: 'users' }}
        value={draft.category}
        // A shop is not a kind of flat: changing the group clears the kind.
        onChange={(next) =>
          change(
            next === 'pg'
              ? { category: next, propertyType: 'pg', purpose: 'rent', transactionType: '', occupancy: '' }
              : {
                  category: next,
                  propertyType: '',
                  occupancy: next === 'residential' ? draft.occupancy : '',
                  ...unitForCategory(draft, next),
                },
          )
        }
      />

      {draft.category === 'pg' ? null : (
        <ChoiceGroup
          name="propertyType"
          legend={`What kind of ${category.label.toLowerCase()} property`}
          options={category.types}
          icons={TYPE_ICONS}
          value={draft.propertyType}
          // A new type takes new follow-up answers: an office is never "in a mall".
          onChange={(propertyType) => update({ propertyType, propertySubtype: '', locatedIn: '' })}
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
