import { amenitiesFor, amenityOptions, amenityQuestions, propertyKind } from '../../amenities';
import { CONFIRMATION, FACING_OPTIONS, TENANT_OPTIONS, type OwnerListingDraft, type YesNo } from '../../post-property';
import type { StepProps } from './BasicsStep';
import { CheckGroup, ChoiceGroup, TextField } from './PostFields';
import { OwnerVerificationCard } from './OwnerVerificationCard';
import { digits } from './post-inputs';
import { ALSO_ALLOWED_OPTIONS, livingAsks } from '../../post-living';

const OFFERED = new Set<string>(ALSO_ALLOWED_OPTIONS.map((option) => option.value));

const WATER_OPTIONS: ReadonlyArray<{ value: OwnerListingDraft['waterSupply']; label: string }> = [
  { value: 'corporation', label: 'Corporation' },
  { value: 'borewell', label: 'Borewell' },
  { value: 'both', label: 'Both' },
];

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
  const isLand = kind === 'plot' || kind === 'agricultural';
  // A commercial lease runs longer: up to 120 months of lock-in.
  const lockInDigits = draft.category === 'commercial' ? 3 : 2;
  // Maintenance is asked with the price, on the pricing step.
  const hasRules = ask.homeRules || ask.nonVeg || ask.lockIn || ask.notice || ask.pgRules;
  const living = livingAsks(draft);
  // Pets and visitors have their own questions; any the listing holds already go back untouched.
  const keptAllowed = draft.allowedInHouse.filter((value) => !OFFERED.has(value));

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
          options={isLand ? [...WATER_OPTIONS, { value: 'none', label: 'None' }] : WATER_OPTIONS}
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
          <h2 className="property-post-subhead">{RULES_HEADING[kind ?? ''] ?? 'Lease rules'}</h2>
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
          {ask.homeRules && !living.flatmates ? (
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
          {living.houseRules ? (
            <CheckGroup
              name="allowed-in-house"
              legend="Also allowed"
              options={ALSO_ALLOWED_OPTIONS}
              values={draft.allowedInHouse.filter((value) => OFFERED.has(value))}
              onChange={(values) => update({ allowedInHouse: [...keptAllowed, ...values] })}
            />
          ) : null}
          {living.pg ? (
            <div className="property-post-row">
              <TextField
                id="post-pg-notice"
                label="Notice period (days)"
                inputMode="numeric"
                value={draft.pgNoticeDays}
                onChange={(text) => update({ pgNoticeDays: digits(text, 3) })}
                hint="Up to 365."
                error={errors.pgNoticeDays}
                optional
              />
              <TextField
                id="post-pg-lock-in"
                label="Lock-in (days)"
                inputMode="numeric"
                value={draft.pgLockInDays}
                onChange={(text) => update({ pgLockInDays: digits(text, 3) })}
                hint="Up to 730. 0 for none."
                error={errors.pgLockInDays}
                optional
              />
            </div>
          ) : null}
          {(ask.lockIn || ask.notice) && !living.pg ? (
            <div className="property-post-row">
              {ask.lockIn ? (
                <TextField
                  id="post-lock-in"
                  label="Lock-in period"
                  inputMode="numeric"
                  value={draft.lockInMonths}
                  onChange={(text) => update({ lockInMonths: digits(text, lockInDigits) })}
                  hint="In months. 0 for none."
                  error={errors.lockInMonths}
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
                  hint="In months, up to 12."
                  error={errors.noticeMonths}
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
