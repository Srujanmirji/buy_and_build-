import type { ReactNode } from 'react';
import { View } from 'react-native';
import {
  CURRENT_BUSINESS_SUGGESTIONS,
  HUB_OPTIONS,
  IDEAL_FOR_SUGGESTIONS,
  LOCATED_NEAR_OPTIONS,
  PANTRY_OPTIONS,
  ZONE_OPTIONS,
  branchAsks,
  buildingTypeOptions,
} from '@buybuild/utils/listing-form/post-branches';
import type { OwnerListingDraft } from '@buybuild/utils/listing-form/post-property';
import { YES_NO, digits } from '@buybuild/utils/listing-form/post-inputs';
import { CheckGroup, ChoiceGroup, Field, Subhead, fieldStyles, type FieldsProps } from '../../fields';
import { TagPicker } from './TagPicker';

type CountKey =
  | 'seatsMin'
  | 'seatsMax'
  | 'cabins'
  | 'meetingRooms'
  | 'privateWashrooms'
  | 'sharedWashrooms'
  | 'passengerLifts'
  | 'serviceLifts'
  | 'staircases'
  | 'entranceWidthFt'
  | 'ceilingHeightFt';

/**
 * "About the space" (the website's CommercialProfile): the building and the
 * zone, then the layout, washrooms and lifts, the shop front, who it suits,
 * and the paperwork. Each question is asked only of the kinds it fits.
 */
export function CommercialProfile({ draft, errors, update }: FieldsProps) {
  const ask = branchAsks(draft);
  const count = (key: CountKey, label: string, maxDigits: number, suffix?: string) => {
    const change = (text: string) => {
      const patch: Partial<OwnerListingDraft> = {};
      patch[key] = digits(text, maxDigits);
      update(patch);
    };
    return <Field label={label} keyboardType="number-pad" value={draft[key]} onChangeText={change} suffix={suffix} error={errors[key]} isOptional />;
  };
  const pair = (first: ReactNode, second: ReactNode) => (
    <View style={fieldStyles.row}>
      <View style={fieldStyles.half}>{first}</View>
      <View style={fieldStyles.half}>{second}</View>
    </View>
  );

  return (
    <>
      <Subhead>About the space</Subhead>
      <ChoiceGroup
        legend="Type of building"
        options={buildingTypeOptions(draft.propertyType)}
        value={draft.buildingType}
        onChange={(buildingType) => update({ buildingType })}
        isOptional
      />
      {ask.zone ? <ChoiceGroup legend="Zone" options={ZONE_OPTIONS} value={draft.zoneType} onChange={(zoneType) => update({ zoneType })} isOptional /> : null}
      {ask.office ? (
        <ChoiceGroup
          legend="In an IT park or business park?"
          options={HUB_OPTIONS}
          value={draft.locationHub}
          onChange={(locationHub) => update({ locationHub })}
          isOptional
        />
      ) : null}

      {ask.office ? (
        <>
          {pair(count('seatsMin', 'Seats, from', 5), count('seatsMax', 'Seats, to', 5))}
          {pair(count('cabins', 'Cabins', 3), count('meetingRooms', 'Meeting rooms', 3))}
        </>
      ) : null}
      {ask.pantry ? <ChoiceGroup legend="Pantry" options={PANTRY_OPTIONS} value={draft.pantry} onChange={(pantry) => update({ pantry })} isOptional /> : null}

      {pair(count('privateWashrooms', 'Private washrooms', 3), count('sharedWashrooms', 'Shared washrooms', 3))}
      {pair(count('passengerLifts', 'Passenger lifts', 2), count('serviceLifts', 'Service lifts', 2))}
      {count('staircases', 'Staircases', 2)}

      {ask.shop ? (
        <>
          {count('entranceWidthFt', 'Entrance width', 3, 'ft')}
          <CheckGroup
            legend="Inside the building, it is next to"
            options={LOCATED_NEAR_OPTIONS}
            values={draft.locatedNear}
            onChange={(locatedNear) => update({ locatedNear })}
          />
          <ChoiceGroup
            legend="Corner shop"
            options={YES_NO}
            value={draft.isCornerProperty}
            onChange={(isCornerProperty) => update({ isCornerProperty })}
            isOptional
          />
          <ChoiceGroup
            legend="Faces the main road"
            options={YES_NO}
            value={draft.isMainRoadFacing}
            onChange={(isMainRoadFacing) => update({ isMainRoadFacing })}
            isOptional
          />
        </>
      ) : null}
      {ask.ceiling ? count('ceilingHeightFt', 'Ceiling height', 3, 'ft') : null}

      <TagPicker
        legend="Good for"
        addLabel="Something else it is good for"
        suggestions={IDEAL_FOR_SUGGESTIONS}
        values={draft.idealFor}
        onChange={(idealFor) => update({ idealFor })}
        error={errors.idealFor}
      />
      {ask.currentBusiness ? (
        <TagPicker
          legend="What runs here now?"
          addLabel="Another business that runs here"
          suggestions={CURRENT_BUSINESS_SUGGESTIONS}
          values={draft.currentBusiness}
          onChange={(currentBusiness) => update({ currentBusiness })}
          error={errors.currentBusiness}
        />
      ) : null}

      {ask.office ? (
        <>
          <ChoiceGroup
            legend={draft.purpose === 'rent' ? 'Open to changing the interiors for a tenant' : 'Open to changing the interiors for a buyer'}
            options={YES_NO}
            value={draft.willModifyInteriors}
            onChange={(willModifyInteriors) => update({ willModifyInteriors })}
            isOptional
          />
          <ChoiceGroup legend="Fire NOC certified" options={YES_NO} value={draft.hasFireNoc} onChange={(hasFireNoc) => update({ hasFireNoc })} isOptional />
          <ChoiceGroup
            legend="Occupancy certificate"
            options={YES_NO}
            value={draft.hasOccupancyCertificate}
            onChange={(hasOccupancyCertificate) => update({ hasOccupancyCertificate })}
            isOptional
          />
        </>
      ) : null}
    </>
  );
}
