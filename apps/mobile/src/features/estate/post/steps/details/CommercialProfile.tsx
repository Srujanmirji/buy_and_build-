import { View } from 'react-native';
import {
  CURRENT_BUSINESS_SUGGESTIONS,
  HUB_OPTIONS,
  IDEAL_FOR_SUGGESTIONS,
  PANTRY_OPTIONS,
  ZONE_OPTIONS,
  branchAsks,
  buildingTypeOptions,
} from '@buybuild/utils/listing-form/post-branches';
import { digits } from '@buybuild/utils/listing-form/post-inputs';
import { ChoiceGroup, Field, YesToggle, fieldStyles, type FieldsProps } from '../../fields';
import { Block } from '../../parts';
import { named } from '../../rowValues';
import { AreaField, MoreAreas, UnitField } from './AreaField';
import { CountRow, Counts } from './CountRow';
import { FurnishingField } from './FurnishingField';
import type { BoardProps } from './HomeDetails';
import { Condition, FloorType, Floors, MoveInCard, Ownership, Parking, Road, SimilarUnits } from './MoreDetails';
import { TagPicker } from './TagPicker';

/**
 * An office, and every commercial kind that is not a shop (PostCommercial):
 * the website's CommercialProfile. Each question is asked only of the kinds it
 * fits. The shop's board shares the parts below.
 */
export function SpaceDetails({ onPick, ...fields }: BoardProps) {
  const { draft, update } = fields;
  const ask = branchAsks(draft);
  return (
    <>
      <Block>
        <AreaField label="Built-up area" {...fields} />
        <UnitField legend="Measured in" count={3} {...fields} />
        <MoreAreas {...fields} />
      </Block>
      {ask.office ? <Seats {...fields} /> : null}
      <Block title="The building">
        <BuildingType {...fields} />
        {ask.office ? (
          <ChoiceGroup legend="Is it in a hub?" options={HUB_OPTIONS} value={draft.locationHub} onChange={(locationHub) => update({ locationHub })} />
        ) : null}
        <Zone {...fields} />
        <CeilingHeight {...fields} />
        <Floors {...fields} />
        <Road {...fields} />
      </Block>
      <Block title="Washrooms, lifts and stairs">
        <Counts>
          <Washrooms {...fields} />
          <Lifts {...fields} />
        </Counts>
      </Block>
      <Block title="Fit-out and parking">
        <FurnishingField {...fields} onPick={onPick} />
        {ask.office ? null : <Pantry {...fields} />}
        <FloorType {...fields} />
        <Parking legend="Parking" {...fields} />
      </Block>
      {ask.office || draft.purpose === 'sale' ? (
        <Block title={ask.office ? 'Papers and changes' : 'Papers'}>
          {ask.office ? <Papers {...fields} /> : null}
          <Ownership {...fields} />
        </Block>
      ) : null}
      <Block title="Who it suits">
        <Condition {...fields} />
        <CurrentBusiness {...fields} />
        <GoodFor {...fields} />
      </Block>
      <MoveInCard withCondition={false} {...fields} />
      <Block>
        <SimilarUnits label="I have more spaces like this" detail="Same building, same size" {...fields} />
      </Block>
    </>
  );
}

function Seats(fields: FieldsProps) {
  const { draft, errors, update } = fields;
  return (
    <Block title="Seats and rooms">
      <View style={fieldStyles.row}>
        {(['seatsMin', 'seatsMax'] as const).map((key) => (
          <View key={key} style={fieldStyles.half}>
            <Field
              label={key === 'seatsMin' ? 'Seats, at least' : 'Seats, at most'}
              keyboardType="number-pad"
              value={draft[key]}
              onChangeText={(text) => update({ [key]: digits(text, 5) })}
              error={errors[key]}
            />
          </View>
        ))}
      </View>
      <Counts>
        <Count {...fields} name="cabins" label="Cabins" />
        <Count {...fields} name="meetingRooms" label="Meeting rooms" />
      </Counts>
      <Pantry {...fields} />
    </Block>
  );
}

type CountKey = 'cabins' | 'meetingRooms' | 'privateWashrooms' | 'sharedWashrooms' | 'passengerLifts' | 'serviceLifts' | 'staircases';

function Count({ draft, errors, update, name, label, max = 999 }: FieldsProps & { name: CountKey; label: string; max?: number }) {
  return <CountRow isTyped label={label} value={draft[name]} onChange={(value) => update({ [name]: value })} max={max} error={errors[name]} />;
}

export function Washrooms(fields: FieldsProps) {
  return (
    <>
      <Count {...fields} name="privateWashrooms" label="Private washrooms" />
      <Count {...fields} name="sharedWashrooms" label="Shared washrooms" />
    </>
  );
}

export function Lifts(fields: FieldsProps) {
  return (
    <>
      <Count {...fields} name="passengerLifts" label="Passenger lifts" max={99} />
      <Count {...fields} name="serviceLifts" label="Service lifts" max={99} />
      <Count {...fields} name="staircases" label="Staircases" max={99} />
    </>
  );
}

export function Pantry({ draft, update }: FieldsProps) {
  return branchAsks(draft).pantry ? (
    <ChoiceGroup legend="Pantry" options={PANTRY_OPTIONS} value={draft.pantry} onChange={(pantry) => update({ pantry })} hint="A wet pantry has a sink and water." />
  ) : null;
}

export function BuildingType({ draft, update }: FieldsProps) {
  return (
    <ChoiceGroup
      legend="Type of building"
      options={named(buildingTypeOptions(draft.propertyType), { standalone_building: 'Standalone' })}
      value={draft.buildingType}
      onChange={(buildingType) => update({ buildingType })}
    />
  );
}

export function Zone({ draft, update }: FieldsProps) {
  return branchAsks(draft).zone ? (
    <ChoiceGroup legend="Zone" options={ZONE_OPTIONS} value={draft.zoneType} onChange={(zoneType) => update({ zoneType })} more={{ count: 3, label: 'More zones' }} />
  ) : null;
}

export function CeilingHeight({ draft, errors, update }: FieldsProps) {
  return branchAsks(draft).ceiling ? (
    <Field
      label="Ceiling height"
      keyboardType="number-pad"
      value={draft.ceilingHeightFt}
      onChangeText={(text) => update({ ceilingHeightFt: digits(text, 3) })}
      suffix="feet"
      error={errors.ceilingHeightFt}
    />
  ) : null;
}

export function GoodFor({ draft, errors, update }: FieldsProps) {
  return (
    <TagPicker
      legend="Good for"
      addLabel="Something else it is good for"
      suggestions={IDEAL_FOR_SUGGESTIONS}
      count={6}
      values={draft.idealFor}
      onChange={(idealFor) => update({ idealFor })}
      error={errors.idealFor}
    />
  );
}

export function CurrentBusiness({ draft, errors, update }: FieldsProps) {
  return branchAsks(draft).currentBusiness ? (
    <TagPicker
      legend="What runs there?"
      addLabel="Another business that runs there"
      suggestions={CURRENT_BUSINESS_SUGGESTIONS}
      count={CURRENT_BUSINESS_SUGGESTIONS.length}
      values={draft.currentBusiness}
      onChange={(currentBusiness) => update({ currentBusiness })}
      error={errors.currentBusiness}
    />
  ) : null;
}

function Papers({ draft, update }: FieldsProps) {
  const who = draft.purpose === 'rent' ? 'tenant' : 'buyer';
  return (
    <View>
      <YesToggle label="Fire safety certificate" detail="Fire NOC, from the fire department" value={draft.hasFireNoc} onChange={(hasFireNoc) => update({ hasFireNoc })} />
      <YesToggle
        label="Occupancy certificate"
        detail="From the city corporation"
        value={draft.hasOccupancyCertificate}
        onChange={(hasOccupancyCertificate) => update({ hasOccupancyCertificate })}
      />
      <YesToggle
        label="I can change the interiors"
        detail={`Walls, cabins or wiring for the ${who}`}
        value={draft.willModifyInteriors}
        onChange={(willModifyInteriors) => update({ willModifyInteriors })}
      />
    </View>
  );
}
