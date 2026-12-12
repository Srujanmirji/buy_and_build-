import { useState } from 'react';
import { AREA_UNITS, type OwnerListingDraft } from '../../post-property';
import { bighaDefault } from '../../land-units';
import { FLOORING_OPTIONS, KITCHEN_OPTIONS, OPEN_SIDES_OPTIONS } from '../../post-options';
import { bedroomRows, conditionOptions } from '../../post-terms';
import { todayInIndia } from '../../../../shared/lib/emi';
import { CheckGroup, ChoiceGroup, TextField } from './PostFields';
import { YES_NO, digits } from './post-inputs';
import type { StepProps } from './BasicsStep';
import { PgProfile } from './PgProfile';
import { CommercialProfile } from './CommercialProfile';
import { PlotProfile } from './PlotProfile';
import { OWNERSHIP } from '../../listing-facts';
import { FurnishingItemsPicker } from '../../../../shared/components/FurnishingItemsPicker';

const decimal = (text: string) => text.replace(/[^\d,.]/g, '');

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

/** One length and breadth per bedroom, in feet. Rows left blank are not sent. */
function BedroomSizes({ draft, update }: Pick<StepProps, 'draft' | 'update'>) {
  const rows = bedroomRows(draft.bedrooms);
  const hasSizes = draft.bedroomSizes.some((size) => size.length !== '' || size.breadth !== '');
  // Optional and rarely known by heart: asked only when the poster wants to give it.
  const [isOpen, setIsOpen] = useState(hasSizes);
  if (rows === 0) return null;
  const sizes = Array.from({ length: rows }, (_, index) => draft.bedroomSizes[index] ?? { length: '', breadth: '' });
  const change = (index: number, patch: Partial<OwnerListingDraft['bedroomSizes'][number]>) =>
    update({ bedroomSizes: sizes.map((size, at) => (at === index ? { ...size, ...patch } : size)) });

  if (!isOpen) {
    return (
      <button type="button" className="property-post-textlink property-post-add" onClick={() => setIsOpen(true)}>
        + Add bedroom sizes <span className="property-post-optional">(optional)</span>
      </button>
    );
  }

  return (
    <fieldset className="property-post-field property-post-sizes">
      <legend className="property-post-label">
        Bedroom sizes<span className="property-post-optional"> (optional, in feet)</span>
      </legend>
      {sizes.map((size, index) => (
        <div className="property-post-size" key={index}>
          <span className="property-post-size-name" aria-hidden="true">
            Bedroom {index + 1}
          </span>
          <label className="sr-only" htmlFor={`post-bedroom-${index + 1}-length`}>
            Bedroom {index + 1} length in feet
          </label>
          <input
            id={`post-bedroom-${index + 1}-length`}
            inputMode="numeric"
            placeholder="Length"
            value={size.length}
            onChange={(event) => change(index, { length: digits(event.target.value, 3) })}
          />
          <span aria-hidden="true">×</span>
          <label className="sr-only" htmlFor={`post-bedroom-${index + 1}-breadth`}>
            Bedroom {index + 1} breadth in feet
          </label>
          <input
            id={`post-bedroom-${index + 1}-breadth`}
            inputMode="numeric"
            placeholder="Breadth"
            value={size.breadth}
            onChange={(event) => change(index, { breadth: digits(event.target.value, 3) })}
          />
          <span aria-hidden="true">ft</span>
        </div>
      ))}
    </fieldset>
  );
}

export function DetailsStep({ draft, errors, update }: StepProps) {
  const isHome = draft.category === 'residential';
  const isPlot = draft.category === 'plot';
  const isBuilt = isHome || draft.category === 'commercial';
  const hasCar = draft.parking === 'four_wheeler' || draft.parking === 'both';
  const conditions = conditionOptions(draft);
  const today = todayInIndia();
  const unit = AREA_UNITS.find((option) => option.value === draft.areaUnit)?.label ?? 'sq ft';
  const usualBigha = bighaDefault(draft.state);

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
      {isHome ? <BedroomSizes draft={draft} update={update} /> : null}

      <ChoiceGroup
        name="areaUnit"
        legend="Area unit"
        options={AREA_UNITS}
        value={draft.areaUnit}
        onChange={(areaUnit) =>
          update(
            areaUnit === 'bigha' && draft.bighaSqft === '' && usualBigha !== undefined
              ? { areaUnit, bighaSqft: String(usualBigha) }
              : { areaUnit },
          )
        }
      />
      {draft.areaUnit === 'bigha' ? (
        <TextField
          id="post-bigha"
          label="1 bigha here is (sq ft)"
          inputMode="numeric"
          value={draft.bighaSqft}
          onChange={(text) => update({ bighaSqft: decimal(text) })}
          hint={
            usualBigha === undefined
              ? 'A bigha differs from place to place. Check the land record for its size here.'
              : `Usual in ${draft.state}. It varies by district, so check the land record.`
          }
          error={errors.bighaSqft}
        />
      ) : null}

      <div className="property-post-row">
        <TextField
          id="post-area"
          label={isPlot ? 'Plot area' : 'Built-up area'}
          inputMode="numeric"
          placeholder={isPlot ? '2400' : '1050'}
          value={draft.area}
          onChange={(text) => update({ area: decimal(text) })}
          hint={`In ${unit}.`}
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
      {isPlot ? <PlotProfile draft={draft} errors={errors} update={update} /> : null}

      {isPlot ? null : (
        <>
          <h2 className="property-post-subhead">Inside</h2>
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
          {isHome ? (
            <ChoiceGroup
              name="kitchen"
              legend="Kitchen"
              options={KITCHEN_OPTIONS}
              value={draft.kitchenType}
              onChange={(kitchenType) => update({ kitchenType })}
              optional
            />
          ) : null}
          <CheckGroup
            name="flooring"
            legend="Flooring"
            options={FLOORING_OPTIONS}
            values={draft.flooring}
            onChange={(flooring) => update({ flooring })}
          />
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
          {hasCar ? (
            <div className="property-post-row">
              <TextField
                id="post-covered-parking"
                label="Covered car spaces"
                inputMode="numeric"
                value={draft.coveredParking}
                onChange={(text) => update({ coveredParking: digits(text, 2) })}
                optional
              />
              <TextField
                id="post-open-parking"
                label="Open car spaces"
                inputMode="numeric"
                value={draft.openParking}
                onChange={(text) => update({ openParking: digits(text, 2) })}
                optional
              />
            </div>
          ) : null}
        </>
      )}

      <h2 className="property-post-subhead">Status</h2>
      {draft.purpose === 'sale' ? (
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
          {draft.possession === 'under_construction' ? (
            <TextField
              id="post-rera"
              label="RERA registration number"
              value={draft.reraNumber}
              onChange={(reraNumber) => update({ reraNumber })}
              placeholder="PRM/KA/RERA/1251/446/PR/171014/000287"
              hint="On the project's RERA certificate. Buyers can check it on the state RERA site."
              error={errors.reraNumber}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
            />
          ) : null}
          <ChoiceGroup
            name="ownership"
            legend="Ownership"
            options={OWNERSHIP_OPTIONS}
            value={draft.ownershipType}
            onChange={(ownershipType) => update({ ownershipType })}
            optional
          />
          <ChoiceGroup
            name="under-loan"
            legend="Is there a loan on it?"
            options={YES_NO}
            value={draft.isUnderLoan}
            onChange={(isUnderLoan) => update({ isUnderLoan })}
            optional
          />
        </>
      ) : null}
      {conditions.length > 0 ? (
        <ChoiceGroup
          name="current-condition"
          legend="What is it now?"
          options={conditions}
          value={draft.currentCondition}
          onChange={(currentCondition) => update({ currentCondition })}
          optional
        />
      ) : null}
      <TextField
        id="post-available"
        label="Available from"
        type="date"
        value={draft.availableFrom}
        onChange={(availableFrom) => update({ availableFrom })}
        optional
      />
      <div className="property-post-field">
        <label className="property-post-check">
          <input
            type="checkbox"
            // Ticked only by today's date, so unticking never wipes a date typed in.
            checked={draft.availableFrom === today}
            onChange={(event) => update({ availableFrom: event.target.checked ? today : '' })}
          />
          <span>Available immediately</span>
        </label>
      </div>

      {draft.category === 'commercial' ? <CommercialProfile draft={draft} errors={errors} update={update} /> : null}

      {isPlot ? null : (
        <>
          <h2 className="property-post-subhead">More about it</h2>
          <div className="property-post-row">
            <TextField
              id="post-carpet"
              label="Carpet area"
              inputMode="numeric"
              value={draft.carpetArea}
              onChange={(text) => update({ carpetArea: decimal(text) })}
              hint="Inside the walls."
              optional
            />
            <TextField
              id="post-super-built-up"
              label="Super built-up area"
              inputMode="numeric"
              value={draft.superBuiltUpArea}
              onChange={(text) => update({ superBuiltUpArea: decimal(text) })}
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
          {isHome ? (
            <ChoiceGroup
              name="open-sides"
              legend="Open sides"
              options={OPEN_SIDES_OPTIONS}
              value={draft.openSides}
              onChange={(openSides) => update({ openSides })}
              optional
            />
          ) : null}
          {isBuilt ? (
            <div className="property-post-row">
              <TextField
                id="post-road-width"
                label="Width of the road in front"
                inputMode="decimal"
                value={draft.roadWidth}
                onChange={(text) => update({ roadWidth: decimal(text) })}
                error={errors.roadWidth}
                optional
              />
              <ChoiceGroup
                name="road-width-unit"
                legend="Road width in"
                options={[
                  { value: 'ft', label: 'Feet' },
                  { value: 'm', label: 'Metres' },
                ]}
                value={draft.roadWidthUnit}
                onChange={(roadWidthUnit) => update({ roadWidthUnit })}
              />
            </div>
          ) : null}
        </>
      )}

      <div className="property-post-field">
        <label className="property-post-check">
          <input
            type="checkbox"
            checked={draft.hasSimilarUnits}
            onChange={(event) => update({ hasSimilarUnits: event.target.checked })}
          />
          <span>More units like this are available</span>
        </label>
      </div>
    </>
  );
}
