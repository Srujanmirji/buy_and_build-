import { View } from 'react-native';
import { parseRupeesToPaise } from '@buybuild/utils/formatters';
import {
  DEPOSIT_OPTIONS,
  MAINTENANCE_INCLUDED_OPTIONS,
  allInclusivePatch,
  brokerageText,
  isAgentOrBuilder,
  pricingChoices,
  taxExcludedPatch,
} from '@buybuild/utils/listing-form/post-inputs';
import { MAINTENANCE_PERIOD_OPTIONS, PAINTING_CHARGES_OPTIONS, PARKING_CHARGES_OPTIONS, UTILITY_OPTIONS } from '@buybuild/utils/listing-form/post-options';
import { asksMembership, depositFor, depositMonthsOf, hasParking } from '@buybuild/utils/listing-form/post-terms';
import { ToggleRow } from '@/features/ui/ToggleRow';
import { CheckGroup, ChoiceGroup, Field, MoneyField, type FieldsProps } from '../../fields';
import { Block } from '../../parts';
import { labelOf, named } from '../../rowValues';
import { perSqft } from './totals';

/** The price step's questions, for each kind of sale and rent to put in its own cards. */

const MONTHS = named(DEPOSIT_OPTIONS, { '1': '1', '2': '2', '6': '6' });
const INCLUDED = named(MAINTENANCE_INCLUDED_OPTIONS, { yes: 'Yes', none: 'None' });
const PERIODS = named(MAINTENANCE_PERIOD_OPTIONS, { quarterly: 'Every 3 months', half_yearly: 'Every 6 months' });
const PARKING = named(PARKING_CHARGES_OPTIONS, { included: 'In the rent', separate: 'Charged extra' });
const PAINTING = named(PAINTING_CHARGES_OPTIONS, { none: 'No charge', as_per_cost: 'Actual cost', one_month: 'One month rent', custom: 'Decide later' });
const OFFERS = {
  free_rental_agreement: 'Free rent agreement',
  free_police_verification: 'Free police check',
  fifteen_days_rent_off: '15 days free',
  one_month_rent_off: '1 month free',
  one_month_deposit: '1 month deposit',
  deposit_10_percent_off: '10% off deposit',
  deposit_30_percent_off: '30% off deposit',
  free_deep_cleaning: 'Free deep cleaning',
  free_painting: 'Free painting',
} as const;

export function Negotiable({ draft, update }: FieldsProps) {
  return <ToggleRow label="Open to talk on rent" isOn={draft.isNegotiable} onChange={(isNegotiable) => update({ isNegotiable })} />;
}

/** All-inclusive, and taxes extra: each turns the other off. */
export function Extras({ draft, update }: FieldsProps) {
  const isSale = draft.purpose === 'sale';
  return (
    <View>
      <ToggleRow
        label={isSale ? 'All-inclusive price' : 'All-inclusive rent'}
        detail={isSale ? 'Nothing more to pay you' : 'Nothing else to pay each month'}
        isOn={draft.isAllInclusive}
        onChange={(isOn) => update(allInclusivePatch(draft, isOn))}
      />
      <ToggleRow
        label="Taxes are extra"
        detail={isSale ? 'Stamp duty, registration and other government charges' : 'Taxes and government charges'}
        isOn={draft.isTaxExcluded}
        onChange={(isOn) => update(taxExcludedPatch(draft, isOn))}
      />
    </View>
  );
}

/** A rental's deposit: picked as months of the rent, or typed in rupees. */
export function Deposit({ draft, errors, update }: FieldsProps) {
  const price = parseRupeesToPaise(draft.price);
  // The one that matches the deposit typed, if any: the rupees stay the answer.
  const months = depositMonthsOf(draft.price, draft.deposit);
  return (
    <>
      {price !== null ? (
        <ChoiceGroup legend="Months of rent" isSegmented options={MONTHS} value={months} onChange={(next) => update({ deposit: depositFor(price, Number(next)) })} />
      ) : null}
      <MoneyField
        label="Deposit amount"
        value={draft.deposit}
        onChangeText={(deposit) => update({ deposit })}
        error={errors.deposit}
        hint={months && months !== '0' ? `${labelOf(DEPOSIT_OPTIONS, months)} of rent` : undefined}
      />
    </>
  );
}

/** The upkeep a building charges; only what this kind of property is asked. */
export function UpkeepCard({ isIncludedAsked, ...fields }: FieldsProps & { isIncludedAsked: boolean }) {
  const { draft, errors, update } = fields;
  const { asksMaintenanceAmount } = pricingChoices(draft);
  const asksMembershipCharge = asksMembership(draft);
  if (!isIncludedAsked && !asksMaintenanceAmount && !asksMembershipCharge) return null;
  const period = draft.maintenancePeriod || 'monthly';
  const rate = draft.category === 'commercial' && period === 'monthly' ? perSqft(draft, draft.maintenance) : '';

  return (
    <Block title="Upkeep">
      {isIncludedAsked ? (
        <ChoiceGroup legend="Is upkeep in the rent?" isSegmented options={INCLUDED} value={draft.maintenanceIncluded} onChange={(maintenanceIncluded) => update({ maintenanceIncluded })} />
      ) : null}
      {asksMaintenanceAmount ? (
        <>
          <MoneyField label="Upkeep charge" value={draft.maintenance} onChangeText={(maintenance) => update({ maintenance })} error={errors.maintenance} hint={rate || undefined} />
          {parseRupeesToPaise(draft.maintenance) ? (
            <ChoiceGroup legend="Paid" options={PERIODS} value={period} onChange={(maintenancePeriod) => update({ maintenancePeriod })} />
          ) : null}
        </>
      ) : null}
      {asksMembershipCharge ? (
        <MoneyField label="Club or membership charge" isOptional value={draft.membershipCharge} onChangeText={(membershipCharge) => update({ membershipCharge })} error={errors.membershipCharge} />
      ) : null}
    </Block>
  );
}

/** What a tenant pays or is given besides the rent. */
export function RentCovers({ draft, update }: FieldsProps) {
  return (
    <>
      {hasParking(draft) ? <ChoiceGroup legend="Parking" options={PARKING} value={draft.parkingCharges} onChange={(parkingCharges) => update({ parkingCharges })} /> : null}
      <ChoiceGroup legend="Painting when they leave" options={PAINTING} value={draft.paintingCharges} onChange={(paintingCharges) => update({ paintingCharges })} />
      <CheckGroup legend="The rent covers" options={UTILITY_OPTIONS} values={draft.utilitiesIncluded} onChange={(utilitiesIncluded) => update({ utilitiesIncluded })} />
    </>
  );
}

export function OffersCard({ draft, update }: FieldsProps) {
  const { rentOfferOptions } = pricingChoices(draft);
  return (
    <Block title="Offers for tenants" isOptional>
      <CheckGroup legend="Pick any you are happy to give" options={named(rentOfferOptions, OFFERS)} values={draft.rentOffers} onChange={(rentOffers) => update({ rentOffers })} />
    </Block>
  );
}

/** Brokerage from an agent or builder. An owner turns agents away on the review step instead. */
export function BrokerageCard({ draft, errors, update }: FieldsProps) {
  if (!isAgentOrBuilder(draft)) return null;
  return (
    <Block title="Brokerage" isOptional>
      <Field
        label="What you charge"
        keyboardType="decimal-pad"
        placeholder="1.5"
        value={draft.brokerage}
        onChangeText={(text) => update({ brokerage: brokerageText(text) })}
        suffix="%"
        hint="A percent of the price, from 0 to 10."
        error={errors.brokerage}
      />
    </Block>
  );
}
