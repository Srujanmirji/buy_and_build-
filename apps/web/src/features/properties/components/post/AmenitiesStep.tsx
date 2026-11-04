import { AMENITY_OPTIONS, FACING_OPTIONS, TENANT_OPTIONS, type YesNo } from '../../post-property';
import type { StepProps } from './BasicsStep';
import { CheckGroup, ChoiceGroup, TextField } from './PostFields';
import { OwnerVerificationCard } from './OwnerVerificationCard';

const digits = (text: string, max: number) => text.replace(/\D/g, '').slice(0, max);

const RULE = (
  yes: string,
  no: string,
): ReadonlyArray<{ value: Exclude<YesNo, ''>; label: string }> => [
  { value: 'yes', label: yes },
  { value: 'no', label: no },
];

/** What comes with it, the owner's rules, and the owner saying it is theirs. */
export function AmenitiesStep({ draft, errors, update }: StepProps) {
  const isPg = draft.propertyType === 'pg';
  return (
    <>
      {isPg ? (
        <>
          <h2 className="property-post-subhead">PG rules</h2>
          <TextField
            id="post-gate-time"
            label="Gate closes at"
            type="time"
            value={draft.gateClosesAt}
            onChange={(gateClosesAt) => update({ gateClosesAt })}
            hint="Leave empty if there is no curfew."
            optional
          />
          <ChoiceGroup
            name="guests"
            legend="Overnight guests"
            options={RULE('Allowed', 'Not allowed')}
            value={draft.guests}
            onChange={(guests) => update({ guests })}
            optional
          />
        </>
      ) : null}

      {draft.category === 'plot' ? null : (
        <>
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

      {draft.purpose === 'rent' ? (
        <>
          {/* Rules the owner sets for the home, not labels on the people who ask. */}
          <h2 className="property-post-subhead">House rules</h2>
          {isPg ? null : (
          <CheckGroup
            name="tenants"
            legend="Who can rent it"
            options={TENANT_OPTIONS}
            values={draft.tenants}
            onChange={(tenants) => update({ tenants })}
            hint="Leave all unticked if anyone can."
          />
          )}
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
            options={[
              ...RULE('Yes, included', 'No, extra'),
              { value: 'none', label: 'No maintenance' },
            ]}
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

      <div className="property-post-field">
        <label className="property-post-check">
          <input
            type="checkbox"
            checked={draft.isOwner}
            onChange={(event) => update({ isOwner: event.target.checked })}
            aria-invalid={errors.isOwner ? true : undefined}
            aria-describedby={errors.isOwner ? 'post-owner-error' : undefined}
          />
          <span>
            I own this property. <a href="/agent">Agent or builder? Use the agent portal.</a>
          </span>
        </label>
        {errors.isOwner ? (
          <p id="post-owner-error" className="property-post-error">
            {errors.isOwner}
          </p>
        ) : null}
      </div>
      <OwnerVerificationCard />
    </>
  );
}
