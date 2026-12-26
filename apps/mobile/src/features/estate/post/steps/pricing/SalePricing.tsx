import { amenityQuestions } from '@buybuild/utils/listing-form/amenities';
import { branchAsks } from '@buybuild/utils/listing-form/post-branches';
import { YES_NO, digits, percentText, pricingChoices } from '@buybuild/utils/listing-form/post-inputs';
import { PRICE_DISPLAY_OPTIONS } from '@buybuild/utils/listing-form/post-options';
import { CheckGroup, ChoiceGroup, Field, MoneyField, type FieldsProps } from '../../fields';
import { Block, SumCard, TipCard } from '../../parts';
import { named } from '../../rowValues';
import { BrokerageCard, Extras, UpkeepCard } from './terms';
import { tenantReturn } from './totals';

const DISPLAYS = named(PRICE_DISPLAY_OPTIONS, { onwards: 'Starting price' });

/** Everything under a sale's asking price. A let commercial space or plot is asked about its tenant first. */
export function SalePricing(fields: FieldsProps) {
  const { draft, errors, update } = fields;
  const { priceIncludesOptions } = pricingChoices(draft);

  return (
    <>
      <Block>
        <ChoiceGroup legend="Show the price as" options={DISPLAYS} value={draft.priceDisplay} onChange={(priceDisplay) => update({ priceDisplay })} />
        <CheckGroup
          legend="The price includes"
          options={named(priceIncludesOptions, { plc: 'Better location charge' })}
          values={draft.priceIncludes}
          onChange={(priceIncludes) => update({ priceIncludes })}
        />
      </Block>
      <Tenant {...fields} />
      <Block>
        <Extras {...fields} />
      </Block>
      <Block title="To book it" isOptional>
        <MoneyField
          label="Booking amount"
          value={draft.bookingAmount}
          onChangeText={(bookingAmount) => update({ bookingAmount })}
          error={errors.bookingAmount}
          hint="The buyer pays this first. It is part of the price."
        />
      </Block>
      <UpkeepCard {...fields} isIncludedAsked={amenityQuestions(draft.propertyType, draft.purpose).maintenance} />
      <Block title="Helps buyers decide" isOptional>
        <MoneyField label="Property tax and dues, a year" value={draft.annualDues} onChangeText={(annualDues) => update({ annualDues })} error={errors.annualDues} />
        <MoneyField label="Rent it could earn, a month" value={draft.expectedRental} onChangeText={(expectedRental) => update({ expectedRental })} error={errors.expectedRental} />
      </Block>
      <BrokerageCard {...fields} />
    </>
  );
}

/**
 * A sale of commercial space or land that already has a tenant, or the
 * return a buyer can expect (the website's CommercialTerms). Asked of nothing
 * else, so a home's price step is unchanged.
 */
function Tenant({ draft, errors, update }: FieldsProps) {
  const ask = branchAsks(draft);
  if (!ask.preLease) return null;
  const question = ask.land ? 'Is it leased out now?' : 'Is there a tenant now?';
  const sum = tenantReturn(draft);

  return (
    <>
      <Block title={question}>
        <ChoiceGroup legend={question} isLegendHidden isSegmented options={YES_NO} value={draft.isPreLeased} onChange={(isPreLeased) => update({ isPreLeased })} />
        {draft.isPreLeased === 'yes' ? (
          <>
            <MoneyField label="Tenant pays, a month" value={draft.currentLeaseRent} onChangeText={(currentLeaseRent) => update({ currentLeaseRent })} error={errors.currentLeaseRent} />
            <Field
              label="Left on the lease"
              keyboardType="number-pad"
              value={draft.leaseYearsRemaining}
              onChangeText={(text) => update({ leaseYearsRemaining: digits(text, 2) })}
              suffix="years"
              error={errors.leaseYearsRemaining}
            />
          </>
        ) : null}
        {draft.isPreLeased === 'no' && ask.roi ? (
          <Field
            label="Return a buyer can expect, a year"
            keyboardType="decimal-pad"
            placeholder="7.5"
            value={draft.expectedRoi}
            onChangeText={(text) => update({ expectedRoi: percentText(text) })}
            suffix="%"
            hint="From 0 to 20."
            error={errors.expectedRoi}
          />
        ) : null}
      </Block>
      {sum ? <SumCard title="What the buyer gets" {...sum} note="Worked out from today's rent and your asking price." /> : null}
      {draft.isPreLeased === 'yes' ? (
        <TipCard icon="document" tone="plain" title="Keep the lease papers ready">
          Buyers ask for the rent agreement.
        </TipCard>
      ) : null}
    </>
  );
}
