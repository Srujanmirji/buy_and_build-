import { pricingChoices } from '@buybuild/utils/listing-form/post-inputs';
import { PAINTING_CHARGES_OPTIONS, PARKING_CHARGES_OPTIONS, RENT_MODE_OPTIONS, UTILITY_OPTIONS } from '@buybuild/utils/listing-form/post-options';
import { hasParking } from '@buybuild/utils/listing-form/post-terms';
import { CheckGroup, ChoiceGroup, type FieldsProps } from '../../fields';
import { labelOf, labelsOf } from '../../rowValues';
import { RowGroup, SheetRow } from '../../SheetRow';
import { LeaseTermsRow } from './CommercialTerms';

/** What a tenant agrees to, one row each. */
export function RentalTerms(fields: FieldsProps) {
  const { draft, update } = fields;
  const { rentOfferOptions } = pricingChoices(draft);
  return (
    <RowGroup title="Rental terms">
      <LeaseTermsRow {...fields} />
      {draft.category === 'residential' ? (
        <SheetRow title="Rent or lease" value={labelOf(RENT_MODE_OPTIONS, draft.rentMode)}>
          <ChoiceGroup legend="Rent or lease" options={RENT_MODE_OPTIONS} value={draft.rentMode} onChange={(rentMode) => update({ rentMode })} isLegendHidden />
        </SheetRow>
      ) : null}
      {hasParking(draft) ? (
        <SheetRow title="Parking charges" value={labelOf(PARKING_CHARGES_OPTIONS, draft.parkingCharges)}>
          <ChoiceGroup
            legend="Parking charges"
            options={PARKING_CHARGES_OPTIONS}
            value={draft.parkingCharges}
            onChange={(parkingCharges) => update({ parkingCharges })}
            isLegendHidden
          />
        </SheetRow>
      ) : null}
      <SheetRow title="Painting charges when moving out" value={labelOf(PAINTING_CHARGES_OPTIONS, draft.paintingCharges)}>
        <ChoiceGroup
          legend="Painting charges when moving out"
          options={PAINTING_CHARGES_OPTIONS}
          value={draft.paintingCharges}
          onChange={(paintingCharges) => update({ paintingCharges })}
          isLegendHidden
        />
      </SheetRow>
      <SheetRow title="Included in the rent" value={labelsOf(UTILITY_OPTIONS, draft.utilitiesIncluded)}>
        <CheckGroup
          legend="Included in the rent"
          options={UTILITY_OPTIONS}
          values={draft.utilitiesIncluded}
          onChange={(utilitiesIncluded) => update({ utilitiesIncluded })}
          isLegendHidden
        />
      </SheetRow>
      <SheetRow title="Offers for tenants" value={labelsOf(rentOfferOptions, draft.rentOffers)}>
        <CheckGroup legend="Offers for tenants" options={rentOfferOptions} values={draft.rentOffers} onChange={(rentOffers) => update({ rentOffers })} isLegendHidden />
      </SheetRow>
    </RowGroup>
  );
}
