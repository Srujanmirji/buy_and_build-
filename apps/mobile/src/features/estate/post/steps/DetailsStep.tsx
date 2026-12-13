import { useState } from 'react';
import { Platform, View } from 'react-native';
import { bighaDefault } from '@buybuild/utils/listing-form/land-units';
import { AREA_UNITS, type OwnerListingDraft } from '@buybuild/utils/listing-form/post-property';
import { FLOORING_OPTIONS, KITCHEN_OPTIONS, OPEN_SIDES_OPTIONS } from '@buybuild/utils/listing-form/post-options';
import { asksCarSpaces, bedroomRows, conditionOptions } from '@buybuild/utils/listing-form/post-terms';
import {
  BEDROOM_OPTIONS,
  FURNISHING_OPTIONS,
  OWNERSHIP_OPTIONS,
  PARKING_OPTIONS,
  POSSESSION_OPTIONS,
  ROAD_WIDTH_UNIT_OPTIONS,
  YES_NO,
  areaUnitPatch,
  dateText,
  decimal,
  digits,
  floorText,
  todayInIndia,
} from '@buybuild/utils/listing-form/post-inputs';
import { Button } from '@/features/ui/Button';
import { FurnishingItemsPicker } from '../../FurnishingItemsPicker';
import { CheckBox, CheckGroup, ChoiceGroup, Field, FieldError, Subhead, fieldStyles, type FieldsProps } from '../fields';

/**
 * A home's profile (mobile posting M2): the website's DetailsStep for a
 * residential listing, question for question. Commercial, plot, PG and
 * flatmate profiles come in M3; the wizard does not reach this step for them.
 */
export function DetailsStep({ draft, errors, update }: FieldsProps) {
  const hasCar = asksCarSpaces(draft);
  const conditions = conditionOptions(draft);
  const today = todayInIndia();
  const unit = AREA_UNITS.find((option) => option.value === draft.areaUnit)?.label ?? 'sq ft';
  const usualBigha = bighaDefault(draft.state);

  return (
    <>
      <ChoiceGroup legend="Bedrooms" options={BEDROOM_OPTIONS} value={draft.bedrooms} onChange={(bedrooms) => update({ bedrooms })} error={errors.bedrooms} />
      <BedroomSizes draft={draft} update={update} />

      <ChoiceGroup legend="Area unit" options={AREA_UNITS} value={draft.areaUnit} onChange={(areaUnit) => update(areaUnitPatch(draft, areaUnit))} />
      {draft.areaUnit === 'bigha' ? (
        <Field
          label="1 bigha here is (sq ft)"
          keyboardType="decimal-pad"
          value={draft.bighaSqft}
          onChangeText={(text) => update({ bighaSqft: decimal(text) })}
          hint={
            usualBigha === undefined
              ? 'A bigha differs from place to place. Check the land record for its size here.'
              : `Usual in ${draft.state}. It varies by district, so check the land record.`
          }
          error={errors.bighaSqft}
        />
      ) : null}
      <View style={fieldStyles.row}>
        <View style={fieldStyles.half}>
          <Field
            label="Built-up area"
            keyboardType="decimal-pad"
            placeholder="1050"
            value={draft.area}
            onChangeText={(text) => update({ area: decimal(text) })}
            suffix={unit}
            error={errors.area}
          />
        </View>
        <View style={fieldStyles.half}>
          <Field
            label="Bathrooms"
            keyboardType="number-pad"
            maxLength={2}
            value={draft.bathrooms}
            onChangeText={(text) => update({ bathrooms: digits(text, 2) })}
            isOptional
          />
        </View>
      </View>

      <Subhead>Inside</Subhead>
      <ChoiceGroup legend="Furnishing" options={FURNISHING_OPTIONS} value={draft.furnishing} onChange={(furnishing) => update({ furnishing })} isOptional />
      {draft.furnishing === 'semi_furnished' || draft.furnishing === 'fully_furnished' ? (
        <FurnishingItemsPicker items={draft.furnishingItems} onChange={(furnishingItems) => update({ furnishingItems })} disabled={false} />
      ) : null}
      <FieldError message={errors.furnishingItems} />
      <ChoiceGroup legend="Kitchen" options={KITCHEN_OPTIONS} value={draft.kitchenType} onChange={(kitchenType) => update({ kitchenType })} isOptional />
      <CheckGroup legend="Flooring" options={FLOORING_OPTIONS} values={draft.flooring} onChange={(flooring) => update({ flooring })} />
      <ChoiceGroup legend="Parking" options={PARKING_OPTIONS} value={draft.parking} onChange={(parking) => update({ parking })} isOptional />
      {hasCar ? (
        <View style={fieldStyles.row}>
          <View style={fieldStyles.half}>
            <Field label="Covered car spaces" keyboardType="number-pad" value={draft.coveredParking} onChangeText={(text) => update({ coveredParking: digits(text, 2) })} isOptional />
          </View>
          <View style={fieldStyles.half}>
            <Field label="Open car spaces" keyboardType="number-pad" value={draft.openParking} onChangeText={(text) => update({ openParking: digits(text, 2) })} isOptional />
          </View>
        </View>
      ) : null}

      <Subhead>Status</Subhead>
      {draft.purpose === 'sale' ? (
        <>
          <ChoiceGroup legend="Possession" options={POSSESSION_OPTIONS} value={draft.possession} onChange={(possession) => update({ possession })} isOptional />
          {draft.possession === 'under_construction' ? (
            <Field
              label="RERA registration number"
              value={draft.reraNumber}
              onChangeText={(reraNumber) => update({ reraNumber })}
              placeholder="PRM/KA/RERA/1251/446/PR/171014/000287"
              hint="On the project's RERA certificate. Buyers can check it on the state RERA site."
              error={errors.reraNumber}
              autoCapitalize="characters"
              autoCorrect={false}
            />
          ) : null}
          <ChoiceGroup legend="Ownership" options={OWNERSHIP_OPTIONS} value={draft.ownershipType} onChange={(ownershipType) => update({ ownershipType })} isOptional />
          <ChoiceGroup legend="Is there a loan on it?" options={YES_NO} value={draft.isUnderLoan} onChange={(isUnderLoan) => update({ isUnderLoan })} isOptional />
        </>
      ) : null}
      {conditions.length > 0 ? (
        <ChoiceGroup legend="What is it now?" options={conditions} value={draft.currentCondition} onChange={(currentCondition) => update({ currentCondition })} isOptional />
      ) : null}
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

      <Subhead>More about it</Subhead>
      <View style={fieldStyles.row}>
        <View style={fieldStyles.half}>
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
        </View>
        <View style={fieldStyles.half}>
          <Field
            label="Super built-up area"
            keyboardType="decimal-pad"
            value={draft.superBuiltUpArea}
            onChangeText={(text) => update({ superBuiltUpArea: decimal(text) })}
            suffix={unit}
            hint="With a share of lobbies, lifts and stairs."
            isOptional
          />
        </View>
      </View>
      <Field label="Balconies" keyboardType="number-pad" value={draft.balconies} onChangeText={(text) => update({ balconies: digits(text, 2) })} isOptional />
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
            isOptional
          />
        </View>
        <View style={fieldStyles.half}>
          <Field label="Floors in the building" keyboardType="number-pad" value={draft.totalFloors} onChangeText={(text) => update({ totalFloors: digits(text, 3) })} isOptional />
        </View>
      </View>
      <ChoiceGroup legend="Open sides" options={OPEN_SIDES_OPTIONS} value={draft.openSides} onChange={(openSides) => update({ openSides })} isOptional />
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

      <CheckBox label="More units like this are available" checked={draft.hasSimilarUnits} onChange={(hasSimilarUnits) => update({ hasSimilarUnits })} />
    </>
  );
}

type Size = OwnerListingDraft['bedroomSizes'][number];

/** One length and breadth per bedroom, in feet; optional, so asked only when the poster wants to give them. */
function BedroomSizes({ draft, update }: Pick<FieldsProps, 'draft' | 'update'>) {
  const rows = bedroomRows(draft.bedrooms);
  const hasSizes = draft.bedroomSizes.some((size) => size.length !== '' || size.breadth !== '');
  const [isOpen, setIsOpen] = useState(hasSizes);
  if (rows === 0) return null;
  if (!isOpen) return <Button label="Add bedroom sizes (optional)" variant="secondary" onPress={() => setIsOpen(true)} />;

  const sizes = Array.from({ length: rows }, (_, index) => draft.bedroomSizes[index] ?? { length: '', breadth: '' });
  const change = (index: number, patch: Partial<Size>) =>
    update({ bedroomSizes: sizes.map((size, at) => (at === index ? { ...size, ...patch } : size)) });

  return (
    <>
      <Subhead>Bedroom sizes</Subhead>
      {sizes.map((size, index) => (
        <View key={index} style={fieldStyles.row}>
          <View style={fieldStyles.half}>
            <Field
              label={`Bedroom ${index + 1} length`}
              keyboardType="number-pad"
              value={size.length}
              onChangeText={(text) => change(index, { length: digits(text, 3) })}
              suffix="ft"
              isOptional
            />
          </View>
          <View style={fieldStyles.half}>
            <Field
              label={`Bedroom ${index + 1} breadth`}
              keyboardType="number-pad"
              value={size.breadth}
              onChangeText={(text) => change(index, { breadth: digits(text, 3) })}
              suffix="ft"
              isOptional
            />
          </View>
        </View>
      ))}
    </>
  );
}
