import type { OwnerListingDraft } from '../../post-property';
import { ChoiceGroup, TextField } from './PostFields';

interface StepProps {
  draft: OwnerListingDraft;
  errors: Partial<Record<keyof OwnerListingDraft, string>>;
  update: (patch: Partial<OwnerListingDraft>) => void;
}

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
