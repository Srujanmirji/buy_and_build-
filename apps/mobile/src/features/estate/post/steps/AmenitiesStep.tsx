import { Fragment } from 'react';
import {
  OTHER_ROOM_OPTIONS,
  OVERLOOKING_OPTIONS,
  POWER_BACKUP_OPTIONS,
  amenityGroups,
  amenityQuestions,
  groupPatch,
  groupTicks,
  powerBackupValue,
  ruleChoices,
  waterOptions,
  withPowerBackup,
} from '@buybuild/utils/listing-form/amenities';
import { digits } from '@buybuild/utils/listing-form/post-inputs';
import { CONFIRMATION, FACING_OPTIONS } from '@buybuild/utils/listing-form/post-property';
import { CheckBox, CheckGroup, ChoiceGroup, Field, FieldError, Subhead, type FieldsProps } from '../fields';
import { RulesFields } from './amenities/RulesFields';

/**
 * What comes with it, the owner's rules, and the owner saying it is theirs:
 * the website's amenities step. Every question depends on what the property
 * is, from the shared rules: an office is not asked about a play area, and
 * land is asked about its road and boundary, not its lift.
 */
export function AmenitiesStep({ draft, errors, update }: FieldsProps) {
  const ask = amenityQuestions(draft.propertyType, draft.purpose);
  const groups = amenityGroups(draft.propertyType);
  const powerBackup = powerBackupValue(draft.amenities, draft.noPowerBackup);

  return (
    <>
      {ask.facing ? (
        <ChoiceGroup legend="Facing" options={FACING_OPTIONS} value={draft.facing} onChange={(facing) => update({ facing })} isOptional />
      ) : null}
      {ask.age ? (
        <Field
          label="Age of the building"
          isOptional
          keyboardType="number-pad"
          value={draft.ageYears}
          onChangeText={(text) => update({ ageYears: digits(text, 3) })}
          hint="In years. 0 if it is new."
          suffix="years"
        />
      ) : null}
      {ask.water ? (
        <ChoiceGroup
          legend="Water supply"
          options={waterOptions(draft.propertyType)}
          value={draft.waterSupply}
          onChange={(waterSupply) => update({ waterSupply })}
          isOptional
        />
      ) : null}
      {ask.gated ? (
        <ChoiceGroup
          legend="Gated, with security"
          options={ruleChoices('Yes', 'No')}
          value={draft.gatedSecurity}
          onChange={(gatedSecurity) => update({ gatedSecurity })}
          isOptional
        />
      ) : null}
      {groups.map((group) => (
        <Fragment key={group.name}>
          <CheckGroup
            legend={group.legend}
            options={group.options}
            values={groupTicks(group, draft.amenities)}
            onChange={(values) => update({ amenities: groupPatch(group, draft.amenities, values) })}
          />
          {/* Straight after the amenities it belongs with, before features and what is nearby. */}
          {group.name === 'amenities' && ask.powerBackup ? (
            <ChoiceGroup
              legend="Power backup"
              options={POWER_BACKUP_OPTIONS}
              value={powerBackup}
              onChange={(level) => update({ amenities: withPowerBackup(draft.amenities, level), noPowerBackup: level === 'none' })}
              isOptional
            />
          ) : null}
        </Fragment>
      ))}
      {ask.otherRooms || ask.overlooking ? <Subhead>{ask.overlooking ? 'Rooms and views' : 'Rooms'}</Subhead> : null}
      {ask.otherRooms ? (
        <CheckGroup legend="Other rooms" options={OTHER_ROOM_OPTIONS} values={draft.otherRooms} onChange={(otherRooms) => update({ otherRooms })} />
      ) : null}
      {ask.overlooking ? (
        <CheckGroup legend="Overlooking" options={OVERLOOKING_OPTIONS} values={draft.overlooking} onChange={(overlooking) => update({ overlooking })} />
      ) : null}

      <RulesFields draft={draft} errors={errors} update={update} />

      <CheckBox label={CONFIRMATION[draft.role || 'owner'].label} checked={draft.isOwner} onChange={(isOwner) => update({ isOwner })} />
      <FieldError message={errors.isOwner} />
    </>
  );
}
