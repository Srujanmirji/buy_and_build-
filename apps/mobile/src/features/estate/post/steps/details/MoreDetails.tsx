import { Platform, View } from 'react-native';
import {
  OWNERSHIP_OPTIONS,
  PARKING_OPTIONS,
  ROAD_WIDTH_UNIT_OPTIONS,
  YES_NO,
  dateText,
  decimal,
  digits,
  floorText,
  todayInIndia,
} from '@buybuild/utils/listing-form/post-inputs';
import { FLOORING_OPTIONS, KITCHEN_OPTIONS, OPEN_SIDES_OPTIONS } from '@buybuild/utils/listing-form/post-options';
import { AREA_UNITS, type OwnerListingDraft } from '@buybuild/utils/listing-form/post-property';
import { asksCarSpaces, conditionOptions } from '@buybuild/utils/listing-form/post-terms';
import { CheckBox, CheckGroup, ChoiceGroup, Field, fieldStyles, type FieldsProps } from '../../fields';
import { addedValue, availableValue, labelOf, labelsOf, parkingValue } from '../../rowValues';
import { RowGroup, SheetRow } from '../../SheetRow';
import { BedroomSizes } from './BedroomSizes';
import { CommercialProfile } from './CommercialProfile';
import { PlotProfile } from './PlotProfile';

const LAND_KEYS = [
  'plotLength',
  'plotBreadth',
  'floorsAllowed',
  'hasConstruction',
  'constructionTypes',
  'electricityConnection',
  'sewage',
  'hasSimilarUnits',
] as const satisfies readonly (keyof OwnerListingDraft)[];

const SPACE_KEYS = [
  'buildingType',
  'zoneType',
  'locationHub',
  'seatsMin',
  'seatsMax',
  'cabins',
  'meetingRooms',
  'pantry',
  'privateWashrooms',
  'sharedWashrooms',
  'passengerLifts',
  'serviceLifts',
  'staircases',
  'entranceWidthFt',
  'locatedNear',
  'isCornerProperty',
  'isMainRoadFacing',
  'ceilingHeightFt',
  'idealFor',
  'currentBusiness',
  'willModifyInteriors',
  'hasFireNoc',
  'hasOccupancyCertificate',
] as const satisfies readonly (keyof OwnerListingDraft)[];

const SIZE_KEYS = [
  'superBuiltUpArea',
  'floor',
  'totalFloors',
  'openSides',
  'roadWidth',
  'hasSimilarUnits',
] as const satisfies readonly (keyof OwnerListingDraft)[];

/** The first problem among these answers: what a closed sheet's row has to say. */
const firstOf = (errors: FieldsProps['errors'], keys: readonly (keyof OwnerListingDraft)[]) =>
  keys.map((key) => errors[key]).find((message) => message !== undefined);

/** "More about it": every optional detail, each behind its row. */
export function MoreDetails({ draft, errors, update }: FieldsProps) {
  const isHome = draft.category === 'residential';
  const isPlot = draft.category === 'plot';
  const fields = { draft, errors, update };
  const today = todayInIndia();
  const conditions = conditionOptions(draft);
  const loan = draft.isUnderLoan === 'yes' ? 'On loan' : draft.isUnderLoan === 'no' ? 'No loan' : '';

  return (
    <RowGroup title="More about it">
      {isPlot ? (
        <SheetRow title="About the land" value={addedValue(draft, LAND_KEYS)} error={firstOf(errors, LAND_KEYS)}>
          <PlotProfile {...fields} />
          <SimilarUnits {...fields} />
        </SheetRow>
      ) : (
        <>
          <SheetRow title={isHome ? 'Kitchen and flooring' : 'Flooring'} value={(isHome && labelOf(KITCHEN_OPTIONS, draft.kitchenType)) || labelsOf(FLOORING_OPTIONS, draft.flooring)}>
            {isHome ? (
              <ChoiceGroup legend="Kitchen" options={KITCHEN_OPTIONS} value={draft.kitchenType} onChange={(kitchenType) => update({ kitchenType })} isOptional />
            ) : null}
            <CheckGroup legend="Flooring" options={FLOORING_OPTIONS} values={draft.flooring} onChange={(flooring) => update({ flooring })} />
          </SheetRow>
          <SheetRow title="Parking" value={parkingValue(draft)}>
            <ChoiceGroup legend="Parking" options={PARKING_OPTIONS} value={draft.parking} onChange={(parking) => update({ parking })} isOptional />
            {asksCarSpaces(draft) ? (
              <>
                <Field label="Covered car spaces" keyboardType="number-pad" value={draft.coveredParking} onChangeText={(text) => update({ coveredParking: digits(text, 2) })} isOptional />
                <Field label="Open car spaces" keyboardType="number-pad" value={draft.openParking} onChangeText={(text) => update({ openParking: digits(text, 2) })} isOptional />
              </>
            ) : null}
          </SheetRow>
        </>
      )}
      {draft.purpose === 'sale' ? (
        <SheetRow title="Ownership and loan" value={labelOf(OWNERSHIP_OPTIONS, draft.ownershipType) || loan}>
          <ChoiceGroup legend="Ownership" options={OWNERSHIP_OPTIONS} value={draft.ownershipType} onChange={(ownershipType) => update({ ownershipType })} isOptional />
          <ChoiceGroup legend="Is there a loan on it?" options={YES_NO} value={draft.isUnderLoan} onChange={(isUnderLoan) => update({ isUnderLoan })} isOptional />
        </SheetRow>
      ) : null}
      <SheetRow title="Available from" value={availableValue(draft.availableFrom, today) || labelOf(conditions, draft.currentCondition)} error={errors.availableFrom}>
        <Field
          label="Available from"
          value={draft.availableFrom}
          onChangeText={(text) => update({ availableFrom: dateText(text) })}
          placeholder="2027-01-15"
          hint="Year, month, day."
          // iOS's number pad has no "-"; Android's numeric keyboard does, and it has no numbers-and-punctuation.
          keyboardType={Platform.select({ ios: 'numbers-and-punctuation', default: 'numeric' })}
          error={errors.availableFrom}
          isOptional
        />
        {/* Ticked only by today's date, so unticking never wipes a date typed in. */}
        <CheckBox label="Available immediately" checked={draft.availableFrom === today} onChange={(checked) => update({ availableFrom: checked ? today : '' })} />
        {conditions.length > 0 ? (
          <ChoiceGroup legend="What is it now?" options={conditions} value={draft.currentCondition} onChange={(currentCondition) => update({ currentCondition })} isOptional />
        ) : null}
      </SheetRow>
      {draft.category === 'commercial' ? (
        <SheetRow title="About the space" value={addedValue(draft, SPACE_KEYS)} error={firstOf(errors, SPACE_KEYS)}>
          <CommercialProfile {...fields} />
        </SheetRow>
      ) : null}
      {isPlot ? null : <SizesRow {...fields} />}
    </RowGroup>
  );
}

function SimilarUnits({ draft, update }: FieldsProps) {
  return <CheckBox label="More units like this are available" checked={draft.hasSimilarUnits} onChange={(hasSimilarUnits) => update({ hasSimilarUnits })} />;
}

function SizesRow(fields: FieldsProps) {
  const { draft, errors, update } = fields;
  const isHome = draft.category === 'residential';
  const unit = labelOf(AREA_UNITS, draft.areaUnit) || 'sq ft';
  const hasBedroomSizes = draft.bedroomSizes.some((size) => size.length !== '' || size.breadth !== '');
  const value = draft.carpetArea ? `${draft.carpetArea} ${unit}` : addedValue(draft, SIZE_KEYS) || (hasBedroomSizes ? 'Added' : '');
  return (
    <SheetRow title="Carpet area, floors and road" value={value} error={firstOf(errors, ['carpetArea', ...SIZE_KEYS])}>
      <Field
        label="Carpet area"
        keyboardType="decimal-pad"
        value={draft.carpetArea}
        onChangeText={(text) => update({ carpetArea: decimal(text) })}
        suffix={unit}
        hint="Inside the walls."
        error={errors.carpetArea}
        isOptional
      />
      <Field
        label="Super built-up area"
        keyboardType="decimal-pad"
        value={draft.superBuiltUpArea}
        onChangeText={(text) => update({ superBuiltUpArea: decimal(text) })}
        suffix={unit}
        hint="With a share of lobbies, lifts and stairs."
        isOptional
      />
      <View style={fieldStyles.row}>
        <View style={fieldStyles.half}>
          <Field
            label="Floor"
            value={draft.floor}
            onChangeText={(text) => update({ floor: floorText(text) })}
            autoCapitalize="characters"
            autoCorrect={false}
            hint="G for the ground floor."
            error={errors.floor}
          />
        </View>
        <View style={fieldStyles.half}>
          <Field label="Total floors" keyboardType="number-pad" value={draft.totalFloors} onChangeText={(text) => update({ totalFloors: digits(text, 3) })} hint="In the building." />
        </View>
      </View>
      <Field
        label="Width of the road in front"
        keyboardType="decimal-pad"
        value={draft.roadWidth}
        onChangeText={(text) => update({ roadWidth: decimal(text) })}
        suffix={draft.roadWidthUnit === 'm' ? 'm' : 'ft'}
        error={errors.roadWidth}
        isOptional
      />
      <ChoiceGroup legend="Road width in" options={ROAD_WIDTH_UNIT_OPTIONS} value={draft.roadWidthUnit} onChange={(roadWidthUnit) => update({ roadWidthUnit })} />
      {isHome ? (
        <>
          <ChoiceGroup legend="Open sides" options={OPEN_SIDES_OPTIONS} value={draft.openSides} onChange={(openSides) => update({ openSides })} isOptional />
          <BedroomSizes draft={draft} update={update} />
        </>
      ) : null}
      <SimilarUnits {...fields} />
    </SheetRow>
  );
}
