import { formatINR, formatPropertyPrice, parseRupeesToPaise } from '@buybuild/utils/formatters';
import { amenityQuestions } from '../../amenities';
import { ratePerSqft } from '../../post-property';
import {
  DEPOSIT_MONTHS,
  MAINTENANCE_PERIOD_OPTIONS,
  PAINTING_CHARGES_OPTIONS,
  PARKING_CHARGES_OPTIONS,
  PRICE_DISPLAY_OPTIONS,
  PRICE_INCLUDES_OPTIONS,
  RENT_MODE_OPTIONS,
  RENT_OFFER_OPTIONS,
  UTILITY_OPTIONS,
} from '../../post-options';
import { asksMembership, depositFor, depositMonthsOf, hasCarParking, hasParking } from '../../post-terms';
import { CheckGroup, ChoiceGroup, TextField } from './PostFields';
import type { StepProps } from './BasicsStep';
import { CommercialLeaseTerms, CommercialTerms } from './CommercialTerms';
import { moneyText } from './post-inputs';
import { PgCharges } from './PgCharges';

const DEPOSIT_CHIPS = DEPOSIT_MONTHS.map((months) => ({
  value: String(months),
  label: months === 0 ? 'None' : months === 1 ? '1 month' : `${months} months`,
}));

/**
 * What it costs and the terms that come with it. A PG prices its rooms on
 * the details step, so here it is asked only its charges and about brokers.
 */
export function PricingStep({ draft, errors, update }: StepProps) {
  if (draft.propertyType === 'pg') {
    return (
      <>
        <PgCharges draft={draft} errors={errors} update={update} />
        <Brokers draft={draft} errors={errors} update={update} />
      </>
    );
  }
  return <PriceAndTerms draft={draft} errors={errors} update={update} />;
}

function PriceAndTerms({ draft, errors, update }: StepProps) {
  const isSale = draft.purpose === 'sale';
  const isPlot = draft.category === 'plot';
  const ask = amenityQuestions(draft.propertyType, draft.purpose);
  const price = parseRupeesToPaise(draft.price);
  const rate = ratePerSqft(draft);
  // The chip that matches the deposit typed, if any: the rupees stay the answer.
  const depositMonths = depositMonthsOf(draft.price, draft.deposit);
  const asksMaintenanceAmount = !isPlot && draft.maintenanceIncluded !== 'yes' && draft.maintenanceIncluded !== 'none';
  const isAgent = isAgentOrBuilder(draft);
  const asksMembershipCharge = asksMembership(draft);
  const priceIncludesOptions = hasCarParking(draft)
    ? PRICE_INCLUDES_OPTIONS
    : PRICE_INCLUDES_OPTIONS.filter((option) => option.value !== 'car_parking');
  // An owner never charges brokerage, so "No brokerage" says nothing coming from one.
  const rentOfferOptions = isAgent ? RENT_OFFER_OPTIONS : RENT_OFFER_OPTIONS.filter((option) => option.value !== 'zero_brokerage');

  return (
    <>
      <h2 className="property-post-subhead">Price</h2>
      <TextField
        id="post-price"
        label={isSale ? 'Asking price' : 'Monthly rent'}
        prefix="₹"
        inputMode="numeric"
        placeholder={isSale ? '45,00,000' : '15,000'}
        value={draft.price}
        onChange={(text) => update({ price: moneyText(text) })}
        hint={
          price !== null
            ? `${formatINR(price)} (${formatPropertyPrice(price)})${isSale ? '' : ' a month'}${
                rate === null ? '' : `. About ${formatINR(rate * 100)} per sq ft.`
              }`
            : undefined
        }
        error={errors.price}
      />
      {isSale ? (
        <ChoiceGroup
          name="price-display"
          legend="Show the price as"
          options={PRICE_DISPLAY_OPTIONS}
          value={draft.priceDisplay}
          onChange={(priceDisplay) => update({ priceDisplay })}
          optional
        />
      ) : (
        <div className="property-post-field">
          <label className="property-post-check">
            <input
              type="checkbox"
              checked={draft.isNegotiable}
              onChange={(event) => update({ isNegotiable: event.target.checked })}
            />
            <span>Price negotiable</span>
          </label>
        </div>
      )}
      <div className="property-post-field">
        <label className="property-post-check">
          <input
            type="checkbox"
            checked={draft.isAllInclusive}
            // All-inclusive and taxes-extra contradict each other: ticking one clears the other.
            onChange={(event) =>
              update({ isAllInclusive: event.target.checked, isTaxExcluded: event.target.checked ? false : draft.isTaxExcluded })
            }
          />
          <span>All-inclusive price</span>
        </label>
        <label className="property-post-check">
          <input
            type="checkbox"
            checked={draft.isTaxExcluded}
            onChange={(event) =>
              update({ isTaxExcluded: event.target.checked, isAllInclusive: event.target.checked ? false : draft.isAllInclusive })
            }
          />
          <span>Taxes and government charges are extra</span>
        </label>
      </div>

      {isSale ? (
        <>
          <CheckGroup
            name="price-includes"
            legend="The price includes"
            options={priceIncludesOptions}
            values={draft.priceIncludes}
            onChange={(priceIncludes) => update({ priceIncludes })}
          />
          <div className="property-post-row">
            <TextField
              id="post-booking"
              label="Booking / token amount"
              prefix="₹"
              inputMode="numeric"
              value={draft.bookingAmount}
              onChange={(text) => update({ bookingAmount: moneyText(text) })}
              error={errors.bookingAmount}
              optional
            />
            <TextField
              id="post-annual-dues"
              label="Annual dues"
              prefix="₹"
              inputMode="numeric"
              value={draft.annualDues}
              onChange={(text) => update({ annualDues: moneyText(text) })}
              error={errors.annualDues}
              optional
            />
          </div>
          <TextField
            id="post-expected-rental"
            label="Rent it could earn a month"
            prefix="₹"
            inputMode="numeric"
            value={draft.expectedRental}
            onChange={(text) => update({ expectedRental: moneyText(text) })}
            error={errors.expectedRental}
            optional
          />
        </>
      ) : (
        <>
          <TextField
            id="post-deposit"
            label="Security deposit"
            prefix="₹"
            inputMode="numeric"
            value={draft.deposit}
            onChange={(text) => update({ deposit: moneyText(text) })}
            error={errors.deposit}
            optional
          />
          {price !== null ? (
            <ChoiceGroup
              name="deposit-months"
              legend="Deposit in months of rent"
              options={DEPOSIT_CHIPS}
              value={depositMonths}
              onChange={(months) =>
                update({ deposit: depositFor(price, Number(months)) })
              }
              optional
            />
          ) : null}
        </>
      )}

      <CommercialTerms draft={draft} errors={errors} update={update} />

      {ask.maintenance || asksMaintenanceAmount || asksMembershipCharge ? (
        <h2 className="property-post-subhead">Maintenance and charges</h2>
      ) : null}
      {ask.maintenance ? (
        <ChoiceGroup
          name="maintenance-included"
          legend="Is maintenance included in the rent?"
          options={[
            { value: 'yes', label: 'Yes, included' },
            { value: 'no', label: 'No, extra' },
            { value: 'none', label: 'No maintenance' },
          ]}
          value={draft.maintenanceIncluded}
          onChange={(maintenanceIncluded) => update({ maintenanceIncluded })}
          optional
        />
      ) : null}
      {asksMaintenanceAmount ? (
        <>
          <TextField
            id="post-maintenance"
            label="Maintenance charge"
            prefix="₹"
            inputMode="numeric"
            value={draft.maintenance}
            onChange={(text) => update({ maintenance: moneyText(text) })}
            error={errors.maintenance}
            optional
          />
          {parseRupeesToPaise(draft.maintenance) ? (
            <ChoiceGroup
              name="maintenance-period"
              legend="Maintenance is paid"
              options={MAINTENANCE_PERIOD_OPTIONS}
              value={draft.maintenancePeriod || 'monthly'}
              onChange={(maintenancePeriod) => update({ maintenancePeriod })}
            />
          ) : null}
        </>
      ) : null}
      {asksMembershipCharge ? (
        <TextField
          id="post-membership"
          label="Club or membership charge"
          prefix="₹"
          inputMode="numeric"
          value={draft.membershipCharge}
          onChange={(text) => update({ membershipCharge: moneyText(text) })}
          error={errors.membershipCharge}
          optional
        />
      ) : null}

      {isSale ? null : (
        <>
          <h2 className="property-post-subhead">Rental terms</h2>
          <CommercialLeaseTerms draft={draft} errors={errors} update={update} />
          {draft.category === 'residential' ? (
            <ChoiceGroup
              name="rent-mode"
              legend="Rent or lease"
              options={RENT_MODE_OPTIONS}
              value={draft.rentMode}
              onChange={(rentMode) => update({ rentMode })}
              optional
            />
          ) : null}
          {hasParking(draft) ? (
            <ChoiceGroup
              name="parking-charges"
              legend="Parking charges"
              options={PARKING_CHARGES_OPTIONS}
              value={draft.parkingCharges}
              onChange={(parkingCharges) => update({ parkingCharges })}
              optional
            />
          ) : null}
          <ChoiceGroup
            name="painting-charges"
            legend="Painting charges when moving out"
            options={PAINTING_CHARGES_OPTIONS}
            value={draft.paintingCharges}
            onChange={(paintingCharges) => update({ paintingCharges })}
            optional
          />
          <CheckGroup
            name="utilities"
            legend="Included in the rent"
            options={UTILITY_OPTIONS}
            values={draft.utilitiesIncluded}
            onChange={(utilitiesIncluded) => update({ utilitiesIncluded })}
          />
          <CheckGroup
            name="rent-offers"
            legend="Offers for tenants"
            options={rentOfferOptions}
            values={draft.rentOffers}
            onChange={(rentOffers) => update({ rentOffers })}
          />
        </>
      )}

      <Brokers draft={draft} errors={errors} update={update} />
    </>
  );
}

const isAgentOrBuilder = (draft: StepProps['draft']) => draft.role === 'agent' || draft.role === 'builder';

/** Brokerage from an agent or builder; an owner can turn brokers away instead. */
function Brokers({ draft, errors, update }: StepProps) {
  return (
    <>
      <h2 className="property-post-subhead">Brokers</h2>
      {isAgentOrBuilder(draft) ? (
        <TextField
          id="post-brokerage"
          label="Brokerage (%)"
          inputMode="decimal"
          placeholder="1.5"
          value={draft.brokerage}
          onChange={(text) => update({ brokerage: text.replace(/[^\d.]/g, '').slice(0, 5) })}
          hint="A percent of the price, from 0 to 10."
          error={errors.brokerage}
          optional
        />
      ) : (
        <div className="property-post-field">
          <label className="property-post-check">
            <input
              type="checkbox"
              checked={draft.noBrokerResponses}
              onChange={(event) => update({ noBrokerResponses: event.target.checked })}
              aria-describedby="post-no-brokers-hint"
            />
            <span>Don&apos;t send me brokers</span>
          </label>
          <p id="post-no-brokers-hint" className="property-post-hint">
            Brokers will not see your number.
          </p>
        </div>
      )}
    </>
  );
}
