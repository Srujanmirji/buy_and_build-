import { CATEGORIES, LOCATED_IN_OPTIONS, SUBTYPE_OPTIONS, type Category, type OwnerListingDraft } from '../../post-property';
import { ChoiceGroup } from './PostFields';

export interface StepProps {
  draft: OwnerListingDraft;
  errors: Partial<Record<keyof OwnerListingDraft, string>>;
  update: (patch: Partial<OwnerListingDraft>) => void;
}

/**
 * What it is: the only questions asked before signing in, and the ones that
 * decide which details come next.
 */
export function BasicsStep({ draft, errors, update }: StepProps) {
  const category = CATEGORIES.find((option) => option.id === draft.category) ?? CATEGORIES[0]!;

  return (
    <>
      <ChoiceGroup
        name="purpose"
        legend="You want to"
        options={[
          { value: 'rent', label: 'Rent it out' },
          { value: 'sale', label: 'Sell it' },
        ]}
        value={draft.purpose}
        // A PG is only ever rented, so selling one starts the type again.
        onChange={(purpose) =>
          update(purpose === 'sale' && draft.category === 'pg' ? { purpose, category: 'residential', propertyType: '' } : { purpose })
        }
      />

      <ChoiceGroup<Category>
        name="category"
        legend="Property type"
        options={CATEGORIES.map((option) => ({ value: option.id, label: option.label }))}
        value={draft.category}
        // A shop is not a kind of flat: changing the group clears the kind.
        onChange={(next) =>
          update(next === 'pg' ? { category: next, propertyType: 'pg', purpose: 'rent' } : { category: next, propertyType: '' })
        }
      />

      {draft.category === 'pg' ? null : (
      <ChoiceGroup
        name="propertyType"
        legend={`What kind of ${category.label.toLowerCase()} property`}
        options={category.types}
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
          optional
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

    </>
  );
}
