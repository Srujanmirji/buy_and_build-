import {
  AREA_UNITS,
  ratePerSqft,
} from '../../post-property';
import { formatINR, formatPropertyPrice, parseRupeesToPaise } from '@buybuild/utils/formatters';
import { ChoiceGroup, TextField } from './PostFields';
import type { StepProps } from './BasicsStep';
import { PgProfile } from './PgProfile';
import { OWNERSHIP } from '../../listing-facts';
import { FurnishingItemsPicker } from '../../../../shared/components/FurnishingItemsPicker';

const digits = (text: string, max: number) => text.replace(/\D/g, '').slice(0, max);

const BEDROOMS = [
  { value: '0', label: '1 RK' },
  { value: '1', label: '1 BHK' },
  { value: '2', label: '2 BHK' },
  { value: '3', label: '3 BHK' },
  { value: '4', label: '4 BHK' },
  { value: '5', label: '5+ BHK' },
];

/**
 * The questions that depend on what it is. A plot has no bedrooms and no
 * furnishing; asking anyway is how forms end up full of guesses.
 */
const OWNERSHIP_OPTIONS = (Object.keys(OWNERSHIP) as Array<keyof typeof OWNERSHIP>).map((value) => ({
  value,
  label: OWNERSHIP[value],
}));

export function DetailsStep({ draft, errors, update }: StepProps) {
  const isHome = draft.category === 'residential';
  const isPlot = draft.category === 'plot';
  const isRent = draft.purpose === 'rent';
  const money = (text: string) => text.replace(/[^\d,.]/g, '');
  const price = parseRupeesToPaise(draft.price);

  if (draft.propertyType === 'pg') return <PgProfile draft={draft} errors={errors} update={update} />;

  return (
    <>
      {isHome ? (
        <ChoiceGroup
          name="bedrooms"
          legend="Bedrooms"
          options={BEDROOMS}
          value={draft.bedrooms}
          onChange={(bedrooms) => update({ bedrooms })}
          error={errors.bedrooms}
        />
      ) : null}

      <ChoiceGroup
        name="areaUnit"
        legend="Area unit"
        options={AREA_UNITS}
        value={draft.areaUnit}
        onChange={(areaUnit) => update({ areaUnit })}
      />

      <div className="property-post-row">
        <TextField
          id="post-area"
          label={isPlot ? 'Plot area' : 'Built-up area'}
          inputMode="numeric"
          placeholder={isPlot ? '2400' : '1050'}
          value={draft.area}
          onChange={(text) => update({ area: text.replace(/[^\d,.]/g, '') })}
          hint={(() => {
            const rate = ratePerSqft(draft);
            const unit = AREA_UNITS.find((option) => option.value === draft.areaUnit)?.label ?? 'sq ft';
            return rate === null ? `In ${unit}.` : `In ${unit}. About ${formatINR(rate * 100)} per sq ft.`;
          })()}
          error={errors.area}
        />
        {isHome ? (
          <TextField
            id="post-bathrooms"
            label="Bathrooms"
            inputMode="numeric"
            maxLength={2}
            value={draft.bathrooms}
            onChange={(text) => update({ bathrooms: text.replace(/\D/g, '') })}
            optional
          />
        ) : null}
      </div>

      <TextField
        id="post-price"
        label={draft.purpose === 'rent' ? 'Monthly rent' : 'Asking price'}
        prefix="₹"
        inputMode="numeric"
        placeholder={draft.purpose === 'rent' ? '15,000' : '45,00,000'}
        value={draft.price}
        onChange={(text) => update({ price: text.replace(/[^\d,.]/g, '') })}
        hint={
          price !== null
            ? `${formatINR(price)} (${formatPropertyPrice(price)})${draft.purpose === 'rent' ? ' a month' : ''}`
            : undefined
        }
        error={errors.price}
      />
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
      <div className="property-post-field">
        <label className="property-post-check">
          <input
            type="checkbox"
            checked={draft.isAllInclusive}
            onChange={(event) => update({ isAllInclusive: event.target.checked })}
          />
          <span>All-inclusive price</span>
        </label>
        <label className="property-post-check">
          <input
            type="checkbox"
            checked={draft.isTaxExcluded}
            onChange={(event) => update({ isTaxExcluded: event.target.checked })}
          />
          <span>Taxes and government charges are extra</span>
        </label>
      </div>

      {isPlot ? null : (
        <>
          <ChoiceGroup
            name="furnishing"
            legend="Furnishing"
            options={[
              { value: 'unfurnished', label: 'Unfurnished' },
              { value: 'semi_furnished', label: 'Semi-furnished' },
              { value: 'fully_furnished', label: 'Fully furnished' },
            ]}
            value={draft.furnishing}
            onChange={(furnishing) => update({ furnishing })}
            optional
          />
          {draft.furnishing === 'semi_furnished' || draft.furnishing === 'fully_furnished' ? (
            <FurnishingItemsPicker
              items={draft.furnishingItems}
              onChange={(furnishingItems) => update({ furnishingItems })}
            />
          ) : null}
          {errors.furnishingItems ? (
            <p className="property-post-error" role="alert">
              {errors.furnishingItems}
            </p>
          ) : null}
          <ChoiceGroup
            name="parking"
            legend="Parking"
            options={[
              { value: 'none', label: 'None' },
              { value: 'two_wheeler', label: 'Bike' },
              { value: 'four_wheeler', label: 'Car' },
              { value: 'both', label: 'Car and bike' },
            ]}
            value={draft.parking}
            onChange={(parking) => update({ parking })}
            optional
          />
        </>
      )}

      {isRent ? (
        <div className="property-post-row">
          <TextField
            id="post-deposit"
            label="Security deposit"
            prefix="₹"
            inputMode="numeric"
            value={draft.deposit}
            onChange={(text) => update({ deposit: money(text) })}
            error={errors.deposit}
            optional
          />
          <TextField
            id="post-available"
            label="Available from"
            type="date"
            value={draft.availableFrom}
            onChange={(availableFrom) => update({ availableFrom })}
            optional
          />
        </div>
      ) : (
        <>
          <ChoiceGroup
            name="possession"
            legend="Possession"
            options={[
              { value: 'ready', label: 'Ready to move' },
              { value: 'under_construction', label: 'Under construction' },
            ]}
            value={draft.possession}
            onChange={(possession) => update({ possession })}
            optional
          />
          <ChoiceGroup
            name="ownership"
            legend="Ownership"
            options={OWNERSHIP_OPTIONS}
            value={draft.ownershipType}
            onChange={(ownershipType) => update({ ownershipType })}
            optional
          />
        </>
      )}

      {isPlot ? null : (
        <>
          <h2 className="property-post-subhead">More about it</h2>
          <div className="property-post-row">
            <TextField
              id="post-carpet"
              label="Carpet area"
              inputMode="numeric"
              value={draft.carpetArea}
              onChange={(text) => update({ carpetArea: text.replace(/[^\d,.]/g, '') })}
              hint="Inside the walls."
              optional
            />
            <TextField
              id="post-super-built-up"
              label="Super built-up area"
              inputMode="numeric"
              value={draft.superBuiltUpArea}
              onChange={(text) => update({ superBuiltUpArea: text.replace(/[^\d,.]/g, '') })}
              hint="With a share of lobbies, lifts and stairs."
              optional
            />
            {isHome ? (
              <TextField
                id="post-balconies"
                label="Balconies"
                inputMode="numeric"
                value={draft.balconies}
                onChange={(text) => update({ balconies: digits(text, 2) })}
                optional
              />
            ) : null}
          </div>
          <div className="property-post-row">
            <TextField
              id="post-floor"
              label="Floor"
              value={draft.floor}
              onChange={(text) => update({ floor: text.replace(/[^\dgG]/g, '').slice(0, 3) })}
              hint="G for the ground floor."
              optional
            />
            <TextField
              id="post-total-floors"
              label="Floors in the building"
              inputMode="numeric"
              value={draft.totalFloors}
              onChange={(text) => update({ totalFloors: digits(text, 3) })}
              optional
            />
          </div>
        </>
      )}


      {isPlot || draft.maintenanceIncluded === 'yes' || draft.maintenanceIncluded === 'none' ? null : (
        <TextField
          id="post-maintenance"
          label="Maintenance a month"
          prefix="₹"
          inputMode="numeric"
          value={draft.maintenance}
          onChange={(text) => update({ maintenance: money(text) })}
          error={errors.maintenance}
          optional
        />
      )}

      {draft.purpose === 'sale' ? (
        <div className="property-post-row">
          <TextField
            id="post-booking"
            label="Booking / token amount"
            prefix="₹"
            inputMode="numeric"
            value={draft.bookingAmount}
            onChange={(text) => update({ bookingAmount: money(text) })}
            error={errors.bookingAmount}
            optional
          />
          <TextField
            id="post-annual-dues"
            label="Annual dues"
            prefix="₹"
            inputMode="numeric"
            value={draft.annualDues}
            onChange={(text) => update({ annualDues: money(text) })}
            error={errors.annualDues}
            optional
          />
        </div>
      ) : null}
    </>
  );
}

