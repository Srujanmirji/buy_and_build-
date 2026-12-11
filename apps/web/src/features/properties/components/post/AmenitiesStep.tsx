import { amenitiesFor, amenityOptions, amenityQuestions, propertyKind } from '../../amenities';
import { CONFIRMATION, FACING_OPTIONS, TENANT_OPTIONS, type YesNo } from '../../post-property';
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

/** What a rental's rules are called, by kind: a shop has no "house" rules. */
const RULES_HEADING: Record<string, string> = {
  home: 'House rules',
  house: 'House rules',
  farmhouse: 'House rules',
  pg: 'PG rules',
};

/**
 * What comes with it, the owner's rules, and the owner saying it is theirs.
 * Every question here depends on what the property is: an office is not
 * asked about a play area or who may cook non-veg, and land is asked about
 * its road and boundary, not its lift.
 */
export function AmenitiesStep({ draft, errors, update }: StepProps) {
  const ask = amenityQuestions(draft.propertyType, draft.purpose);
  const options = amenityOptions(draft.propertyType);
  const kind = propertyKind(draft.propertyType);
  const hasRules =
    ask.homeRules || ask.nonVeg || ask.maintenance || ask.lockIn || ask.notice || ask.pgRules;

  return (
    <>
      {ask.facing ? (
        <ChoiceGroup
          name="facing"
          legend="Facing"
          options={FACING_OPTIONS}
          value={draft.facing}
          onChange={(facing) => update({ facing })}
          optional
        />
      ) : null}
      {ask.age ? (
        <TextField
          id="post-age"
          label="Age of the building"
          inputMode="numeric"
          value={draft.ageYears}
          onChange={(text) => update({ ageYears: digits(text, 3) })}
          hint="In years. 0 if it is new."
          optional
        />
      ) : null}
      {ask.water ? (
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
      ) : null}
      {ask.gated ? (
        <ChoiceGroup
          name="gated"
          legend="Gated, with security"
          options={RULE('Yes', 'No')}
          value={draft.gatedSecurity}
          onChange={(gatedSecurity) => update({ gatedSecurity })}
          optional
        />
      ) : null}
      {options.length > 0 ? (
        <CheckGroup
          name="amenities"
          legend={kind === 'plot' || kind === 'agricultural' ? 'Features' : 'Amenities'}
          options={options}
          // A tick from another kind of property stays in the draft, unseen and unsent.
          values={amenitiesFor(draft.propertyType, draft.amenities)}
          onChange={(amenities) => update({ amenities })}
        />
      ) : null}

      {hasRules ? (
        <>
          {/* Rules the owner sets for the place, not labels on the people who ask. */}
          <h2 className="property-post-subhead">{RULES_HEADING[kind ?? ''] ?? 'Rental terms'}</h2>
          {ask.pgRules ? (
            <>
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
          {ask.homeRules ? (
            <CheckGroup
              name="tenants"
              legend="Who can rent it"
              options={TENANT_OPTIONS}
              values={draft.tenants}
              onChange={(tenants) => update({ tenants })}
              hint="Leave all unticked if anyone can."
            />
          ) : null}
          {ask.nonVeg ? (
            <ChoiceGroup
              name="non-veg"
              legend="Non-veg cooking"
              options={RULE('Allowed', 'Not allowed')}
              value={draft.nonVeg}
              onChange={(nonVeg) => update({ nonVeg })}
              optional
            />
          ) : null}
          {ask.homeRules ? (
            <ChoiceGroup
              name="pets"
              legend="Pets"
              options={RULE('Allowed', 'Not allowed')}
              value={draft.pets}
              onChange={(pets) => update({ pets })}
              optional
            />
          ) : null}
          {ask.maintenance ? (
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
          ) : null}
          {ask.lockIn || ask.notice ? (
            <div className="property-post-row">
              {ask.lockIn ? (
                <TextField
                  id="post-lock-in"
                  label="Lock-in period"
                  inputMode="numeric"
                  value={draft.lockInMonths}
                  onChange={(text) => update({ lockInMonths: digits(text, 2) })}
                  hint="In months. 0 for none."
                  optional
                />
              ) : null}
              {ask.notice ? (
                <TextField
                  id="post-notice"
                  label="Notice period"
                  inputMode="numeric"
                  value={draft.noticeMonths}
                  onChange={(text) => update({ noticeMonths: digits(text, 2) })}
                  hint="In months."
                  optional
                />
              ) : null}
            </div>
          ) : null}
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
          <span>{CONFIRMATION[draft.role || 'owner'].label}</span>
        </label>
        {errors.isOwner ? (
          <p id="post-owner-error" className="property-post-error">
            {errors.isOwner}
          </p>
        ) : null}
      </div>
      {/* The Verified badge is proof of ownership, so only an owner is offered it. */}
      {draft.role === 'agent' || draft.role === 'builder' ? null : <OwnerVerificationCard />}
    </>
  );
}
