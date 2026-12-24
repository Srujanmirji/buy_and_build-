import { StyleSheet, View } from 'react-native';
import { formatINR, formatPropertyPrice, parseRupeesToPaise } from '@buybuild/utils/formatters';
import { amenityQuestions } from '@buybuild/utils/listing-form/amenities';
import { allInclusivePatch, moneyText, pricingChoices, taxExcludedPatch } from '@buybuild/utils/listing-form/post-inputs';
import { PRICE_DISPLAY_OPTIONS } from '@buybuild/utils/listing-form/post-options';
import { ratePerSqft } from '@buybuild/utils/listing-form/post-property';
import { NumberField } from '@/features/ui/NumberField';
import { ToggleRow } from '@/features/ui/ToggleRow';
import { CheckGroup, ChoiceGroup, FieldError, Space, type FieldsProps } from '../fields';
import { inOrder, plainNumber } from '../rowValues';
import { MoneyRow, RowGroup } from '../SheetRow';
import { BrokerageRow } from './pricing/BrokerageRow';
import { TenantAndReturnsRow } from './pricing/CommercialTerms';
import { DepositRow } from './pricing/DepositRow';
import { MaintenanceRow } from './pricing/MaintenanceRow';
import { PgCharges } from './pricing/PgCharges';
import { RentalTerms } from './pricing/RentalTerms';

/** The design's order for what the price includes. */
const INCLUDES_ORDER = ['car_parking', 'club_membership', 'plc'];

/**
 * Price and terms (mobile posting M2 and M3): the website's PricingStep for
 * every kind, for rent or sale. A PG prices its rooms on the details step, so
 * here it is asked only its charges and about brokers. Rupees are typed; the
 * shared request mapping sends them as whole paise.
 */
export function PricingStep(fields: FieldsProps) {
  return fields.draft.propertyType === 'pg' ? <PgCharges {...fields} /> : <PriceAndTerms {...fields} />;
}

function PriceAndTerms(fields: FieldsProps) {
  const { draft, errors, update } = fields;
  const isSale = draft.purpose === 'sale';
  const price = parseRupeesToPaise(draft.price);
  const rate = ratePerSqft(draft);
  const { priceIncludesOptions } = pricingChoices(draft);
  const readable = price === null ? undefined : `${formatPropertyPrice(price)}${isSale ? '' : ' a month'}`;

  return (
    <>
      <Space size={28} />
      <View style={styles.price}>
        <NumberField
          label={isSale ? 'Asking price' : 'Monthly rent'}
          hasDecimals
          placeholder={isSale ? '45,00,000' : '15,000'}
          value={plainNumber(draft.price)}
          onChangeText={(text) => update({ price: moneyText(text) })}
          readable={readable}
          readableNote={rate === null ? undefined : `About ${formatINR(rate * 100)} per sq ft`}
          hasError={Boolean(errors.price)}
        />
        <FieldError message={errors.price} />
      </View>
      {isSale ? (
        <>
          <Space size={44} />
          <ChoiceGroup legend="Show the price as" options={PRICE_DISPLAY_OPTIONS} value={draft.priceDisplay} onChange={(priceDisplay) => update({ priceDisplay })} isOptional />
          <Space size={44} />
          <CheckGroup
            legend="The price includes"
            options={priceIncludesOptions}
            drawnOptions={inOrder(priceIncludesOptions, INCLUDES_ORDER)}
            values={draft.priceIncludes}
            onChange={(priceIncludes) => update({ priceIncludes })}
          />
        </>
      ) : null}
      <Space size={28} />
      {isSale ? null : <ToggleRow label="Price negotiable" isOn={draft.isNegotiable} onChange={(isNegotiable) => update({ isNegotiable })} />}
      <ToggleRow label="All-inclusive price" isOn={draft.isAllInclusive} onChange={(isOn) => update(allInclusivePatch(draft, isOn))} />
      {/* Broken where the design breaks it. */}
      <ToggleRow label={'Taxes and government\ncharges are extra'} isOn={draft.isTaxExcluded} onChange={(isOn) => update(taxExcludedPatch(draft, isOn))} />

      <Space size={44} />
      <RowGroup title="Other amounts">
        {isSale ? (
          <MoneyRow title="Booking or token amount" value={draft.bookingAmount} onChange={(bookingAmount) => update({ bookingAmount })} error={errors.bookingAmount} />
        ) : (
          <DepositRow {...fields} />
        )}
        <MaintenanceRow {...fields} isIncludedAsked={amenityQuestions(draft.propertyType, draft.purpose).maintenance} />
        {isSale ? (
          <>
            <MoneyRow title="Annual dues" value={draft.annualDues} onChange={(annualDues) => update({ annualDues })} error={errors.annualDues} />
            <MoneyRow title="Rent it could earn a month" value={draft.expectedRental} onChange={(expectedRental) => update({ expectedRental })} error={errors.expectedRental} />
          </>
        ) : null}
        <TenantAndReturnsRow {...fields} />
        <BrokerageRow {...fields} />
      </RowGroup>
      {isSale ? null : (
        <>
          <Space size={44} />
          <RentalTerms {...fields} />
        </>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  price: { gap: 12 },
});
