import { StyleSheet, View } from 'react-native';
import { allInclusivePatch, pricingChoices, taxExcludedPatch } from '@buybuild/utils/listing-form/post-inputs';
import { PAINTING_CHARGES_OPTIONS, PARKING_CHARGES_OPTIONS, RENT_MODE_OPTIONS, UTILITY_OPTIONS } from '@buybuild/utils/listing-form/post-options';
import { hasParking } from '@buybuild/utils/listing-form/post-terms';
import { ToggleRow } from '@/features/ui/ToggleRow';
import { CheckGroup, ChoiceGroup, type FieldsProps } from '../../fields';
import { Block, RowCard, ToggleCard } from '../../parts';
import { labelOf, labelsOf } from '../../rowValues';
import { SheetRow } from '../../SheetRow';
import { BrokerageRow } from './BrokerageRow';
import { IconTiles } from './IconTiles';

const PAINTING_QUESTION = 'Painting charges when moving out';
const UTILITY_ICONS = { electricity: 'bolt', water: 'water' } as const;

/** The three yes-or-no questions about a rent. */
export function RentToggles({ draft, update }: FieldsProps) {
  return (
    <ToggleCard>
      <ToggleRow label="Price negotiable" isOn={draft.isNegotiable} onChange={(isNegotiable) => update({ isNegotiable })} />
      <ToggleRow label="All-inclusive price" isOn={draft.isAllInclusive} onChange={(isOn) => update(allInclusivePatch(draft, isOn))} />
      <ToggleRow label="Taxes and government charges are extra" isOn={draft.isTaxExcluded} onChange={(isOn) => update(taxExcludedPatch(draft, isOn))} />
    </ToggleCard>
  );
}

export function UtilitiesBlock({ draft, update }: FieldsProps) {
  return (
    <Block title="Included in the rent" isOptional>
      <IconTiles
        legend="Included in the rent"
        columns={2}
        options={UTILITY_OPTIONS}
        icons={UTILITY_ICONS}
        values={draft.utilitiesIncluded}
        onChange={(utilitiesIncluded) => update({ utilitiesIncluded })}
      />
    </Block>
  );
}

function Parking({ draft, update, isHidden = false }: FieldsProps & { isHidden?: boolean }) {
  return (
    <ChoiceGroup
      legend="Parking charges"
      isSubLegend
      isLegendHidden={isHidden}
      isSegmented
      options={PARKING_CHARGES_OPTIONS}
      value={draft.parkingCharges}
      onChange={(parkingCharges) => update({ parkingCharges })}
    />
  );
}

function Painting({ draft, update, isHidden = false }: FieldsProps & { isHidden?: boolean }) {
  return (
    <ChoiceGroup
      legend={PAINTING_QUESTION}
      isSubLegend
      isLegendHidden={isHidden}
      options={PAINTING_CHARGES_OPTIONS}
      value={draft.paintingCharges}
      onChange={(paintingCharges) => update({ paintingCharges })}
    />
  );
}

function OffersRow({ draft, update }: FieldsProps) {
  const { rentOfferOptions } = pricingChoices(draft);
  return (
    <SheetRow title="Offers for tenants" value={labelsOf(rentOfferOptions, draft.rentOffers)}>
      <CheckGroup legend="Offers for tenants" options={rentOfferOptions} values={draft.rentOffers} onChange={(rentOffers) => update({ rentOffers })} isLegendHidden />
    </SheetRow>
  );
}

/** What a home's tenant agrees to, asked on the page. */
export function RentalTerms(fields: FieldsProps) {
  const { draft, update } = fields;
  return (
    <Block title="Rental terms" isOptional>
      <View style={styles.terms}>
        {draft.category === 'residential' ? (
          <ChoiceGroup
            legend="Rent or lease"
            isSubLegend
            isSegmented
            options={RENT_MODE_OPTIONS}
            value={draft.rentMode}
            onChange={(rentMode) => update({ rentMode })}
          />
        ) : null}
        {hasParking(draft) ? <Parking {...fields} /> : null}
        <Painting {...fields} />
        <RowCard>
          <OffersRow {...fields} />
          <BrokerageRow {...fields} />
        </RowCard>
      </View>
    </Block>
  );
}

/** A commercial tenant's terms, as rows of the lease's "Other terms". */
export function RentalRows(fields: FieldsProps) {
  const { draft, update } = fields;
  return (
    <>
      {hasParking(draft) ? (
        <SheetRow title="Parking charges" value={labelOf(PARKING_CHARGES_OPTIONS, draft.parkingCharges)}>
          <Parking {...fields} isHidden />
        </SheetRow>
      ) : null}
      <SheetRow title={PAINTING_QUESTION} value={labelOf(PAINTING_CHARGES_OPTIONS, draft.paintingCharges)}>
        <Painting {...fields} isHidden />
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
      <OffersRow {...fields} />
    </>
  );
}

const styles = StyleSheet.create({
  terms: { gap: 22 },
});
