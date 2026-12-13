import { View } from 'react-native';
import { formatINR, formatPropertyPrice, parseRupeesToPaise } from '@buybuild/utils/formatters';
import { amenityQuestions } from '@buybuild/utils/listing-form/amenities';
import { ratePerSqft } from '@buybuild/utils/listing-form/post-property';
import {
  MAINTENANCE_PERIOD_OPTIONS,
  PAINTING_CHARGES_OPTIONS,
  PARKING_CHARGES_OPTIONS,
  PRICE_DISPLAY_OPTIONS,
  RENT_MODE_OPTIONS,
  UTILITY_OPTIONS,
} from '@buybuild/utils/listing-form/post-options';
import { asksMembership, depositFor, depositMonthsOf, hasParking } from '@buybuild/utils/listing-form/post-terms';
import {
  DEPOSIT_OPTIONS,
  MAINTENANCE_INCLUDED_OPTIONS,
  allInclusivePatch,
  brokerageText,
  isAgentOrBuilder,
  moneyText,
  pricingChoices,
  taxExcludedPatch,
} from '@buybuild/utils/listing-form/post-inputs';
import { CheckBox, CheckGroup, ChoiceGroup, Field, Subhead, fieldStyles, type FieldsProps } from '../fields';

/**
 * A home's price and terms (mobile posting M2): the website's PricingStep for
 * a residential listing, for rent or sale. Rupees are typed; the shared
 * request mapping sends them as whole paise.
 */
export function PricingStep({ draft, errors, update }: FieldsProps) {
  const isSale = draft.purpose === 'sale';
  const ask = amenityQuestions(draft.propertyType, draft.purpose);
  const price = parseRupeesToPaise(draft.price);
  const rate = ratePerSqft(draft);
  // The chip that matches the deposit typed, if any: the rupees stay the answer.
  const depositMonths = depositMonthsOf(draft.price, draft.deposit);
  const { asksMaintenanceAmount, priceIncludesOptions, rentOfferOptions } = pricingChoices(draft);
  const asksMembershipCharge = asksMembership(draft);
  const priceHint =
    price === null
      ? undefined
      : `${formatINR(price)} (${formatPropertyPrice(price)})${isSale ? '' : ' a month'}${rate === null ? '' : `. About ${formatINR(rate * 100)} per sq ft.`}`;

  return (
    <>
      <Subhead>Price</Subhead>
      <Field
        label={isSale ? 'Asking price' : 'Monthly rent'}
        prefix="₹"
        keyboardType="decimal-pad"
        placeholder={isSale ? '45,00,000' : '15,000'}
        value={draft.price}
        onChangeText={(text) => update({ price: moneyText(text) })}
        hint={priceHint}
        error={errors.price}
      />
      {isSale ? (
        <ChoiceGroup legend="Show the price as" options={PRICE_DISPLAY_OPTIONS} value={draft.priceDisplay} onChange={(priceDisplay) => update({ priceDisplay })} isOptional />
      ) : (
        <CheckBox label="Price negotiable" checked={draft.isNegotiable} onChange={(isNegotiable) => update({ isNegotiable })} />
      )}
      <CheckBox label="All-inclusive price" checked={draft.isAllInclusive} onChange={(checked) => update(allInclusivePatch(draft, checked))} />
      <CheckBox label="Taxes and government charges are extra" checked={draft.isTaxExcluded} onChange={(checked) => update(taxExcludedPatch(draft, checked))} />

      {isSale ? (
        <>
          <CheckGroup legend="The price includes" options={priceIncludesOptions} values={draft.priceIncludes} onChange={(priceIncludes) => update({ priceIncludes })} />
          <View style={fieldStyles.row}>
            <View style={fieldStyles.half}>
              <Field
                label="Booking / token amount"
                prefix="₹"
                keyboardType="decimal-pad"
                value={draft.bookingAmount}
                onChangeText={(text) => update({ bookingAmount: moneyText(text) })}
                error={errors.bookingAmount}
                isOptional
              />
            </View>
            <View style={fieldStyles.half}>
              <Field
                label="Annual dues"
                prefix="₹"
                keyboardType="decimal-pad"
                value={draft.annualDues}
                onChangeText={(text) => update({ annualDues: moneyText(text) })}
                error={errors.annualDues}
                isOptional
              />
            </View>
          </View>
          <Field
            label="Rent it could earn a month"
            prefix="₹"
            keyboardType="decimal-pad"
            value={draft.expectedRental}
            onChangeText={(text) => update({ expectedRental: moneyText(text) })}
            error={errors.expectedRental}
            isOptional
          />
        </>
      ) : (
        <>
          <Field
            label="Security deposit"
            prefix="₹"
            keyboardType="decimal-pad"
            value={draft.deposit}
            onChangeText={(text) => update({ deposit: moneyText(text) })}
            error={errors.deposit}
            isOptional
          />
          {price !== null ? (
            <ChoiceGroup
              legend="Deposit in months of rent"
              options={DEPOSIT_OPTIONS}
              value={depositMonths}
              onChange={(months) => update({ deposit: depositFor(price, Number(months)) })}
              isOptional
            />
          ) : null}
        </>
      )}

      {ask.maintenance || asksMaintenanceAmount || asksMembershipCharge ? <Subhead>Maintenance and charges</Subhead> : null}
      {ask.maintenance ? (
        <ChoiceGroup
          legend="Is maintenance included in the rent?"
          options={MAINTENANCE_INCLUDED_OPTIONS}
          value={draft.maintenanceIncluded}
          onChange={(maintenanceIncluded) => update({ maintenanceIncluded })}
          isOptional
        />
      ) : null}
      {asksMaintenanceAmount ? (
        <>
          <Field
            label="Maintenance charge"
            prefix="₹"
            keyboardType="decimal-pad"
            value={draft.maintenance}
            onChangeText={(text) => update({ maintenance: moneyText(text) })}
            error={errors.maintenance}
            isOptional
          />
          {parseRupeesToPaise(draft.maintenance) ? (
            <ChoiceGroup
              legend="Maintenance is paid"
              options={MAINTENANCE_PERIOD_OPTIONS}
              value={draft.maintenancePeriod || 'monthly'}
              onChange={(maintenancePeriod) => update({ maintenancePeriod })}
            />
          ) : null}
        </>
      ) : null}
      {asksMembershipCharge ? (
        <Field
          label="Club or membership charge"
          prefix="₹"
          keyboardType="decimal-pad"
          value={draft.membershipCharge}
          onChangeText={(text) => update({ membershipCharge: moneyText(text) })}
          error={errors.membershipCharge}
          isOptional
        />
      ) : null}

      {isSale ? null : (
        <>
          <Subhead>Rental terms</Subhead>
          <ChoiceGroup legend="Rent or lease" options={RENT_MODE_OPTIONS} value={draft.rentMode} onChange={(rentMode) => update({ rentMode })} isOptional />
          {hasParking(draft) ? (
            <ChoiceGroup
              legend="Parking charges"
              options={PARKING_CHARGES_OPTIONS}
              value={draft.parkingCharges}
              onChange={(parkingCharges) => update({ parkingCharges })}
              isOptional
            />
          ) : null}
          <ChoiceGroup
            legend="Painting charges when moving out"
            options={PAINTING_CHARGES_OPTIONS}
            value={draft.paintingCharges}
            onChange={(paintingCharges) => update({ paintingCharges })}
            isOptional
          />
          <CheckGroup legend="Included in the rent" options={UTILITY_OPTIONS} values={draft.utilitiesIncluded} onChange={(utilitiesIncluded) => update({ utilitiesIncluded })} />
          <CheckGroup legend="Offers for tenants" options={rentOfferOptions} values={draft.rentOffers} onChange={(rentOffers) => update({ rentOffers })} />
        </>
      )}

      {/* Brokerage from an agent or builder. An owner turns agents away on the review step instead. */}
      {isAgentOrBuilder(draft) ? (
        <>
          <Subhead>Brokers</Subhead>
          <Field
            label="Brokerage (%)"
            keyboardType="decimal-pad"
            placeholder="1.5"
            value={draft.brokerage}
            onChangeText={(text) => update({ brokerage: brokerageText(text) })}
            suffix="%"
            hint="A percent of the price, from 0 to 10."
            error={errors.brokerage}
            isOptional
          />
        </>
      ) : null}
    </>
  );
}
