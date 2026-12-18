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
import { CheckGroup, ChoiceGroup, TextField } from './PostFields';
import type { StepProps } from './BasicsStep';
import { TagPicker } from './TagPicker';
import { YES_NO, digits } from './post-inputs';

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
 * "About the space": what a business looking for commercial space filters
 * on. Context comes first (the building and the zone), then the layout,
 * washrooms and lifts, the shop front, who it suits, and the paperwork.
 * Each question is asked only of the kinds of space it fits.
 */
export function CommercialProfile({ draft, errors, update }: StepProps) {
  const ask = branchAsks(draft);
  const count = (key: CountKey, label: string, maxDigits: number, hint?: string) => (
    <TextField
      id={`post-${key}`}
      label={label}
      inputMode="numeric"
      value={draft[key]}
      onChange={(text) => update({ [key]: digits(text, maxDigits) } as Partial<OwnerListingDraft>)}
      hint={hint}
      error={errors[key]}
      optional
    />
  );

  return (
    <>
      <h2 className="property-post-subhead">About the space</h2>
      <ChoiceGroup
        name="building-type"
        legend="Type of building"
        options={buildingTypeOptions(draft.propertyType)}
        value={draft.buildingType}
        onChange={(buildingType) => update({ buildingType })}
        optional
      />
      {ask.zone ? (
        <ChoiceGroup
          name="zone-type"
          legend="Zone"
          options={ZONE_OPTIONS}
          value={draft.zoneType}
          onChange={(zoneType) => update({ zoneType })}
          optional
        />
      ) : null}
      {ask.office ? (
        <ChoiceGroup
          name="location-hub"
          legend="In an IT park or business park?"
          options={HUB_OPTIONS}
          value={draft.locationHub}
          onChange={(locationHub) => update({ locationHub })}
          optional
        />
      ) : null}

      {ask.office ? (
        <>
          <div className="property-post-row">
            {count('seatsMin', 'Seats, from', 5)}
            {count('seatsMax', 'Seats, to', 5)}
          </div>
          <div className="property-post-row">
            {count('cabins', 'Cabins', 3)}
            {count('meetingRooms', 'Meeting rooms', 3)}
          </div>
        </>
      ) : null}
      {ask.pantry ? (
        <ChoiceGroup
          name="pantry"
          legend="Pantry"
          options={PANTRY_OPTIONS}
          value={draft.pantry}
          onChange={(pantry) => update({ pantry })}
          optional
        />
      ) : null}

      <div className="property-post-row">
        {count('privateWashrooms', 'Private washrooms', 3)}
        {count('sharedWashrooms', 'Shared washrooms', 3)}
      </div>
      <div className="property-post-row">
        {count('passengerLifts', 'Passenger lifts', 2)}
        {count('serviceLifts', 'Service lifts', 2)}
      </div>
      {count('staircases', 'Staircases', 2)}

      {ask.shop ? (
        <>
          {count('entranceWidthFt', 'Entrance width (ft)', 3)}
          <CheckGroup
            name="located-near"
            legend="Inside the building, it is next to"
            options={LOCATED_NEAR_OPTIONS}
            values={draft.locatedNear}
            onChange={(locatedNear) => update({ locatedNear })}
          />
          <ChoiceGroup
            name="corner-property"
            legend="Corner shop"
            options={YES_NO}
            value={draft.isCornerProperty}
            onChange={(isCornerProperty) => update({ isCornerProperty })}
            optional
          />
          <ChoiceGroup
            name="main-road-facing"
            legend="Faces the main road"
            options={YES_NO}
            value={draft.isMainRoadFacing}
            onChange={(isMainRoadFacing) => update({ isMainRoadFacing })}
            optional
          />
        </>
      ) : null}
      {ask.ceiling ? count('ceilingHeightFt', 'Ceiling height (ft)', 3) : null}

      <TagPicker
        name="ideal-for"
        legend="Good for"
        addLabel="Something else it is good for"
        suggestions={IDEAL_FOR_SUGGESTIONS}
        values={draft.idealFor}
        onChange={(idealFor) => update({ idealFor })}
        error={errors.idealFor}
      />
      {ask.currentBusiness ? (
        <TagPicker
          name="current-business"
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
            name="modify-interiors"
            legend={
              draft.purpose === 'rent'
                ? 'Open to changing the interiors for a tenant'
                : 'Open to changing the interiors for a buyer'
            }
            options={YES_NO}
            value={draft.willModifyInteriors}
            onChange={(willModifyInteriors) => update({ willModifyInteriors })}
            optional
          />
          <ChoiceGroup
            name="fire-noc"
            legend="Fire NOC certified"
            options={YES_NO}
            value={draft.hasFireNoc}
            onChange={(hasFireNoc) => update({ hasFireNoc })}
            optional
          />
          <ChoiceGroup
            name="occupancy-certificate"
            legend="Occupancy certificate"
            options={YES_NO}
            value={draft.hasOccupancyCertificate}
            onChange={(hasOccupancyCertificate) => update({ hasOccupancyCertificate })}
            optional
          />
        </>
      ) : null}
    </>
  );
}
