import {
  AMENITY_OPTIONS,
  FACING_OPTIONS,
  FURNISHING_ITEMS,
  FURNISHING_ITEM_MAX,
  TENANT_OPTIONS,
  type OwnerListingDraft,
  type YesNo,
} from '../../post-property';
import { CheckGroup, ChoiceGroup, TextField } from './PostFields';

interface StepProps {
  draft: OwnerListingDraft;
  errors: Partial<Record<keyof OwnerListingDraft, string>>;
  update: (patch: Partial<OwnerListingDraft>) => void;
}

const digits = (text: string, max: number) => text.replace(/\D/g, '').slice(0, max);

const RULE = (yes: string, no: string): ReadonlyArray<{ value: Exclude<YesNo, ''>; label: string }> => [
  { value: 'yes', label: yes },
  { value: 'no', label: no },
];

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
export function DetailsStep({ draft, errors, update }: StepProps) {
  const isHome = draft.category === 'residential';
  const isPlot = draft.category === 'plot';
  const isRent = draft.purpose === 'rent';
  const money = (text: string) => text.replace(/[^\d,.]/g, '');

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

      <div className="property-post-row">
        <TextField
          id="post-area"
          label={isPlot ? 'Plot area' : 'Built-up area'}
          inputMode="numeric"
          placeholder={isPlot ? '2400' : '1050'}
          value={draft.area}
          onChange={(text) => update({ area: text.replace(/[^\d,]/g, '') })}
          hint="In square feet."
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
            <FurnishingItemsField
              items={draft.furnishingItems}
              onChange={(furnishingItems) => update({ furnishingItems })}
            />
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
              onChange={(text) => update({ carpetArea: text.replace(/[^\d,]/g, '') })}
              hint="Inside the walls, in square feet."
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
          <ChoiceGroup
            name="facing"
            legend="Facing"
            options={FACING_OPTIONS}
            value={draft.facing}
            onChange={(facing) => update({ facing })}
            optional
          />
          <TextField
            id="post-age"
            label="Age of the building"
            inputMode="numeric"
            value={draft.ageYears}
            onChange={(text) => update({ ageYears: digits(text, 3) })}
            hint="In years. 0 if it is new."
            optional
          />
          <ChoiceGroup
            name="water"
            legend="Water supply"
            options={[
              { value: 'corporation', label: 'Corporation' },
              { value: 'borewell', label: 'Borewell' },
              { value: 'both', label: 'Both' },
            ]}
            value={draft.waterSupply}
            onChange={(waterSupply) => update({ waterSupply })}
            optional
          />
          <ChoiceGroup
            name="gated"
            legend="Gated, with security"
            options={RULE('Yes', 'No')}
            value={draft.gatedSecurity}
            onChange={(gatedSecurity) => update({ gatedSecurity })}
            optional
          />
          <CheckGroup
            name="amenities"
            legend="Amenities"
            options={AMENITY_OPTIONS}
            values={draft.amenities}
            onChange={(amenities) => update({ amenities })}
          />
        </>
      )}

      {isRent ? (
        <>
          {/* Rules the owner sets for the home, not labels on the people who ask. */}
          <h2 className="property-post-subhead">House rules</h2>
          <CheckGroup
            name="tenants"
            legend="Who can rent it"
            options={TENANT_OPTIONS}
            values={draft.tenants}
            onChange={(tenants) => update({ tenants })}
            hint="Leave all unticked if anyone can."
          />
          <ChoiceGroup
            name="non-veg"
            legend="Non-veg cooking"
            options={RULE('Allowed', 'Not allowed')}
            value={draft.nonVeg}
            onChange={(nonVeg) => update({ nonVeg })}
            optional
          />
          <ChoiceGroup
            name="pets"
            legend="Pets"
            options={RULE('Allowed', 'Not allowed')}
            value={draft.pets}
            onChange={(pets) => update({ pets })}
            optional
          />
          <ChoiceGroup
            name="maintenance-included"
            legend="Is maintenance included in the rent?"
            options={[...RULE('Yes, included', 'No, extra'), { value: 'none', label: 'No maintenance' }]}
            value={draft.maintenanceIncluded}
            onChange={(maintenanceIncluded) => update({ maintenanceIncluded })}
            optional
          />
          <div className="property-post-row">
            <TextField
              id="post-lock-in"
              label="Lock-in period"
              inputMode="numeric"
              value={draft.lockInMonths}
              onChange={(text) => update({ lockInMonths: digits(text, 2) })}
              hint="In months. 0 for none."
              optional
            />
            <TextField
              id="post-notice"
              label="Notice period"
              inputMode="numeric"
              value={draft.noticeMonths}
              onChange={(text) => update({ noticeMonths: digits(text, 2) })}
              hint="In months."
              optional
            />
          </div>
        </>
      ) : null}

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
    </>
  );
}

/**
 * How many of each item comes with a furnished home, so a buyer reads
 * "Fan × 3, Geyser" rather than guessing what "semi-furnished" means.
 */
function FurnishingItemsField({
  items,
  onChange,
}: {
  items: Record<string, number>;
  onChange: (items: Record<string, number>) => void;
}) {
  // A new object each time, and an item at zero is left out entirely.
  const set = (key: string, count: number) =>
    onChange(
      Object.fromEntries(
        Object.entries({ ...items, [key]: Math.min(count, FURNISHING_ITEM_MAX) }).filter(([, n]) => n > 0),
      ),
    );

  return (
    <fieldset className="property-post-choices property-post-items">
      <legend>
        What comes with it <span className="property-post-optional">(optional)</span>
      </legend>
      <ul>
        {FURNISHING_ITEMS.map((item) => {
          const count = items[item.value] ?? 0;
          return (
            <li key={item.value} data-on={count > 0}>
              <span>{item.label}</span>
              <span className="property-post-stepper">
                <button
                  type="button"
                  aria-label={`One fewer ${item.label.toLowerCase()}`}
                  disabled={count === 0}
                  onClick={() => set(item.value, count - 1)}
                >
                  −
                </button>
                <output aria-label={`${item.label}: ${count}`}>{count}</output>
                <button
                  type="button"
                  aria-label={`One more ${item.label.toLowerCase()}`}
                  disabled={count >= FURNISHING_ITEM_MAX}
                  onClick={() => set(item.value, count + 1)}
                >
                  +
                </button>
              </span>
            </li>
          );
        })}
      </ul>
    </fieldset>
  );
}
