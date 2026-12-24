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
  propertyKind,
  ruleChoices,
  waterOptions,
  withPowerBackup,
} from '@buybuild/utils/listing-form/amenities';
import { digits } from '@buybuild/utils/listing-form/post-inputs';
import { CONFIRMATION, FACING_OPTIONS } from '@buybuild/utils/listing-form/post-property';
import { CheckBox, CheckGroup, ChoiceGroup, Field, FieldError, Space, type FieldsProps } from '../fields';
import { inOrder, labelOf, labelsOf, yearsValue } from '../rowValues';
import { RowGroup, SheetRow } from '../SheetRow';
import { RulesRows } from './amenities/RulesRows';

const GATED = ruleChoices('Yes', 'No');

/** The design's order, drawn for a house; a flat has a longer list of its own and keeps it. */
const HOUSE_AMENITIES = ['garden', 'car_parking', 'cctv', 'terrace', 'solar', 'borewell'];
const FEATURES = ['vaastu_compliant', 'high_ceiling', 'recently_renovated', 'false_ceiling', 'central_ac', 'corner_property', 'servant_entry'];

/**
 * What comes with it, the owner's rules, and the owner saying it is theirs:
 * the website's amenities step. Every question depends on what the property
 * is, from the shared rules: an office is not asked about a play area, and
 * land is asked about its road and boundary, not its lift.
 */
export function AmenitiesStep({ draft, errors, update }: FieldsProps) {
  const ask = amenityQuestions(draft.propertyType, draft.purpose);
  const groups = amenityGroups(draft.propertyType);
  const isHouse = propertyKind(draft.propertyType) === 'house';
  const waters = waterOptions(draft.propertyType);
  const hasRows = ask.facing || ask.age || ask.water || ask.gated || ask.otherRooms || ask.overlooking;

  return (
    <>
      {groups.map((group, index) => (
        <Fragment key={group.name}>
          <Space size={index === 0 ? 28 : 44} />
          <CheckGroup
            legend={group.legend}
            // The step's own title asks about the first ones.
            isLegendHidden={group.name === 'amenities'}
            options={group.options}
            drawnOptions={group.name === 'features' ? inOrder(group.options, FEATURES) : isHouse ? inOrder(group.options, HOUSE_AMENITIES) : undefined}
            values={groupTicks(group, draft.amenities)}
            onChange={(values) => update({ amenities: groupPatch(group, draft.amenities, values) })}
          />
        </Fragment>
      ))}
      {ask.powerBackup ? (
        <>
          <Space size={44} />
          <ChoiceGroup
            legend="Power backup"
            isSegmented
            options={POWER_BACKUP_OPTIONS}
            value={powerBackupValue(draft.amenities, draft.noPowerBackup)}
            onChange={(level) => update({ amenities: withPowerBackup(draft.amenities, level), noPowerBackup: level === 'none' })}
            isOptional
          />
        </>
      ) : null}
      {hasRows ? (
        <>
          <Space size={44} />
          <RowGroup title={draft.category === 'plot' ? 'About the place' : 'About the building'}>
            {ask.facing ? (
              <SheetRow title="Facing" value={labelOf(FACING_OPTIONS, draft.facing)}>
                <ChoiceGroup legend="Facing" options={FACING_OPTIONS} value={draft.facing} onChange={(facing) => update({ facing })} isLegendHidden />
              </SheetRow>
            ) : null}
            {ask.age ? (
              <SheetRow title="Age of the building" value={yearsValue(draft.ageYears)}>
                <Field
                  label="Age of the building"
                  keyboardType="number-pad"
                  value={draft.ageYears}
                  onChangeText={(text) => update({ ageYears: digits(text, 3) })}
                  hint="In years. 0 if it is new."
                  suffix="years"
                />
              </SheetRow>
            ) : null}
            {ask.water ? (
              <SheetRow title="Water supply" value={labelOf(waters, draft.waterSupply)}>
                <ChoiceGroup legend="Water supply" options={waters} value={draft.waterSupply} onChange={(waterSupply) => update({ waterSupply })} isLegendHidden />
              </SheetRow>
            ) : null}
            {ask.gated ? (
              <SheetRow title="Gated, with security" value={labelOf(GATED, draft.gatedSecurity)}>
                <ChoiceGroup legend="Gated, with security" options={GATED} value={draft.gatedSecurity} onChange={(gatedSecurity) => update({ gatedSecurity })} isLegendHidden />
              </SheetRow>
            ) : null}
            {ask.otherRooms ? (
              <SheetRow title="Other rooms" value={labelsOf(OTHER_ROOM_OPTIONS, draft.otherRooms)}>
                <CheckGroup legend="Other rooms" options={OTHER_ROOM_OPTIONS} values={draft.otherRooms} onChange={(otherRooms) => update({ otherRooms })} isLegendHidden />
              </SheetRow>
            ) : null}
            {ask.overlooking ? (
              <SheetRow title="Overlooking" value={labelsOf(OVERLOOKING_OPTIONS, draft.overlooking)}>
                <CheckGroup legend="Overlooking" options={OVERLOOKING_OPTIONS} values={draft.overlooking} onChange={(overlooking) => update({ overlooking })} isLegendHidden />
              </SheetRow>
            ) : null}
          </RowGroup>
        </>
      ) : null}
      <RulesRows draft={draft} errors={errors} update={update} />

      <Space size={28} />
      <CheckBox label={CONFIRMATION[draft.role || 'owner'].label} checked={draft.isOwner} onChange={(isOwner) => update({ isOwner })} />
      <FieldError message={errors.isOwner} />
    </>
  );
}
