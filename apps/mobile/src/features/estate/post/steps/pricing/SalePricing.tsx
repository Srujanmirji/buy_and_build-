import { StyleSheet, View } from 'react-native';
import { amenityQuestions } from '@buybuild/utils/listing-form/amenities';
import { branchAsks } from '@buybuild/utils/listing-form/post-branches';
import { allInclusivePatch, pricingChoices, taxExcludedPatch } from '@buybuild/utils/listing-form/post-inputs';
import { PRICE_DISPLAY_OPTIONS } from '@buybuild/utils/listing-form/post-options';
import { ToggleRow } from '@/features/ui/ToggleRow';
import { CheckGroup, ChoiceGroup, type FieldsProps } from '../../fields';
import { ToggleCard } from '../../parts';
import { inOrder, labelsOf } from '../../rowValues';
import { MoneyRow, RowGroup, SheetRow } from '../../SheetRow';
import { BrokerageRow } from './BrokerageRow';
import { TenantBlock } from './CommercialTerms';
import { MaintenanceRows } from './MaintenanceRow';

/** The design's order for what the price includes. */
const INCLUDES_ORDER = ['car_parking', 'club_membership', 'plc'];

/** Everything under a sale's asking price. A let commercial space or plot is asked about its tenant first. */
export function SalePricing(fields: FieldsProps) {
  const { draft, errors, update } = fields;
  const { preLease } = branchAsks(draft);
  const { priceIncludesOptions } = pricingChoices(draft);
  const ordered = inOrder(priceIncludesOptions, INCLUDES_ORDER);
  const includes = (isRow: boolean) => (
    <CheckGroup
      legend="The price includes"
      isRows={!isRow}
      isLegendHidden={isRow}
      options={priceIncludesOptions}
      drawnOptions={ordered}
      values={draft.priceIncludes}
      onChange={(priceIncludes) => update({ priceIncludes })}
    />
  );

  return (
    <>
      <TenantBlock {...fields} />
      <ChoiceGroup
        legend="Show the price as"
        options={PRICE_DISPLAY_OPTIONS}
        value={draft.priceDisplay}
        onChange={(priceDisplay) => update({ priceDisplay })}
        isOptional
      />
      <View style={styles.price}>
        {/* Where the tenant is asked about, this folds into a row below to keep the page short. */}
        {preLease ? null : includes(false)}
        <ToggleCard>
          <ToggleRow label="All-inclusive price" isOn={draft.isAllInclusive} onChange={(isOn) => update(allInclusivePatch(draft, isOn))} />
          <ToggleRow label="Taxes and government charges are extra" isOn={draft.isTaxExcluded} onChange={(isOn) => update(taxExcludedPatch(draft, isOn))} />
        </ToggleCard>
      </View>
      <RowGroup title="Other amounts">
        {preLease ? (
          <SheetRow title="The price includes" value={labelsOf(ordered, draft.priceIncludes)}>
            {includes(true)}
          </SheetRow>
        ) : null}
        <MoneyRow
          title="Booking / token amount"
          value={draft.bookingAmount}
          onChange={(bookingAmount) => update({ bookingAmount })}
          error={errors.bookingAmount}
        />
        <MaintenanceRows {...fields} isIncludedAsked={amenityQuestions(draft.propertyType, draft.purpose).maintenance} />
        <MoneyRow title="Annual dues" value={draft.annualDues} onChange={(annualDues) => update({ annualDues })} error={errors.annualDues} />
        <MoneyRow
          title="Rent it could earn a month"
          value={draft.expectedRental}
          onChange={(expectedRental) => update({ expectedRental })}
          error={errors.expectedRental}
        />
        <BrokerageRow {...fields} />
      </RowGroup>
    </>
  );
}

const styles = StyleSheet.create({
  price: { gap: 12 },
});
