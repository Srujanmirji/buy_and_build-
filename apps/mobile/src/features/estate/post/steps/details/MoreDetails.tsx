import { Platform, View } from 'react-native';
import {
  OWNERSHIP_OPTIONS,
  PARKING_OPTIONS,
  POSSESSION_OPTIONS,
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
import { asksCarSpaces, bedroomRows, conditionOptions } from '@buybuild/utils/listing-form/post-terms';
import { DisclosureRow } from '@/features/ui/DisclosureRow';
import { ToggleRow } from '@/features/ui/ToggleRow';
import { CheckBox, CheckGroup, ChoiceGroup, Field, FieldError, fieldStyles, type FieldsProps } from '../../fields';
import { RowItem, ToggleCard } from '../../parts';
import { addedValue, availableValue, labelOf, labelsOf, parkingValue } from '../../rowValues';
import { SheetRow } from '../../SheetRow';
import { stepFields } from '../../stepPlan';
import { BedroomSizes } from './BedroomSizes';
import { includedValue } from './summaries';

/** The optional details the boards keep behind rows, and the two questions that close them. */

const SIZE_KEYS = ['superBuiltUpArea', 'floor', 'totalFloors', 'openSides', 'roadWidth'] as const satisfies readonly (keyof OwnerListingDraft)[];

/** The first problem among these answers: what a closed sheet's row has to say. */
export const firstOf = (errors: FieldsProps['errors'], keys: readonly (keyof OwnerListingDraft)[]) =>
  keys.map((key) => errors[key]).find((message) => message !== undefined);

/** Ready or not, and the RERA number that "Under construction" asks for. Asked of a sale. */
export function Possession({ draft, errors, update }: FieldsProps) {
  if (draft.purpose !== 'sale') return null;
  return (
    <View style={{ gap: 24 }}>
      <ChoiceGroup legend="Possession" isSegmented options={POSSESSION_OPTIONS} value={draft.possession} onChange={(possession) => update({ possession })} isOptional />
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
    </View>
  );
}

export function KitchenRow({ draft, update }: FieldsProps) {
  const isHome = draft.category === 'residential';
  return (
    <SheetRow title={isHome ? 'Kitchen and flooring' : 'Flooring'} value={(isHome && labelOf(KITCHEN_OPTIONS, draft.kitchenType)) || labelsOf(FLOORING_OPTIONS, draft.flooring)}>
      {isHome ? (
        <ChoiceGroup legend="Kitchen" options={KITCHEN_OPTIONS} value={draft.kitchenType} onChange={(kitchenType) => update({ kitchenType })} isOptional />
      ) : null}
      <CheckGroup legend="Flooring" options={FLOORING_OPTIONS} values={draft.flooring} onChange={(flooring) => update({ flooring })} />
    </SheetRow>
  );
}

export function ParkingRow({ draft, update }: FieldsProps) {
  return (
    <SheetRow title="Parking" value={parkingValue(draft)}>
      <ChoiceGroup legend="Parking" options={PARKING_OPTIONS} value={draft.parking} onChange={(parking) => update({ parking })} isOptional />
      {asksCarSpaces(draft) ? (
        <>
          <Field label="Covered car spaces" keyboardType="number-pad" value={draft.coveredParking} onChangeText={(text) => update({ coveredParking: digits(text, 2) })} isOptional />
          <Field label="Open car spaces" keyboardType="number-pad" value={draft.openParking} onChangeText={(text) => update({ openParking: digits(text, 2) })} isOptional />
        </>
      ) : null}
    </SheetRow>
  );
}

const loanValue = (draft: OwnerListingDraft) => (draft.isUnderLoan === 'yes' ? 'On loan' : draft.isUnderLoan === 'no' ? 'No loan' : '');

function Ownership({ draft, update }: FieldsProps) {
  return <ChoiceGroup legend="Ownership" options={OWNERSHIP_OPTIONS} value={draft.ownershipType} onChange={(ownershipType) => update({ ownershipType })} isOptional />;
}

function Loan({ draft, update }: FieldsProps) {
  return <ChoiceGroup legend="Is there a loan on it?" options={YES_NO} value={draft.isUnderLoan} onChange={(isUnderLoan) => update({ isUnderLoan })} isOptional />;
}

/** One row for both, asked of a sale. */
export function OwnershipRow(fields: FieldsProps) {
  const { draft } = fields;
  if (draft.purpose !== 'sale') return null;
  return (
    <SheetRow title="Ownership and loan" value={labelOf(OWNERSHIP_OPTIONS, draft.ownershipType) || loanValue(draft)}>
      <Ownership {...fields} />
      <Loan {...fields} />
    </SheetRow>
  );
}

/** The plot board's two rows for the same two questions. */
export function PlotOwnershipRows(fields: FieldsProps) {
  const { draft } = fields;
  if (draft.purpose !== 'sale') return null;
  return (
    <>
      <SheetRow title="Ownership" value={labelOf(OWNERSHIP_OPTIONS, draft.ownershipType)}>
        <Ownership {...fields} />
      </SheetRow>
      <SheetRow title="Is there a loan on it?" value={loanValue(draft)}>
        <Loan {...fields} />
      </SheetRow>
    </>
  );
}

function Condition({ draft, update }: FieldsProps) {
  const conditions = conditionOptions(draft);
  return conditions.length > 0 ? (
    <ChoiceGroup legend="What is it now?" options={conditions} value={draft.currentCondition} onChange={(currentCondition) => update({ currentCondition })} isOptional />
  ) : null;
}

/** "What is it now?" on its own row, where the board gives it one. */
export function ConditionRow(fields: FieldsProps) {
  const conditions = conditionOptions(fields.draft);
  return conditions.length > 0 ? (
    <SheetRow title="What is it now?" value={labelOf(conditions, fields.draft.currentCondition)}>
      <Condition {...fields} />
    </SheetRow>
  ) : null;
}

export function AvailableRow({ hasCondition = false, ...fields }: FieldsProps & { hasCondition?: boolean }) {
  const { draft, errors, update } = fields;
  const today = todayInIndia();
  const condition = hasCondition ? labelOf(conditionOptions(draft), draft.currentCondition) : '';
  return (
    <SheetRow title="Available from" value={availableValue(draft.availableFrom, today) || condition} error={errors.availableFrom}>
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
      {hasCondition ? <Condition {...fields} /> : null}
    </SheetRow>
  );
}

const hasBedroomSizes = (draft: OwnerListingDraft) => draft.bedroomSizes.some((size) => size.length !== '' || size.breadth !== '');

export function BedroomSizesRow({ draft, update }: FieldsProps) {
  if (bedroomRows(draft.bedrooms) === 0) return null;
  return (
    <SheetRow title="Bedroom sizes" value={hasBedroomSizes(draft) ? 'Added' : ''}>
      <BedroomSizes draft={draft} update={update} />
    </SheetRow>
  );
}

export function SizesRow({ withBedroomSizes = false, ...fields }: FieldsProps & { withBedroomSizes?: boolean }) {
  const { draft, errors, update } = fields;
  const isHome = draft.category === 'residential';
  const unit = labelOf(AREA_UNITS, draft.areaUnit) || 'sq ft';
  const sizes = withBedroomSizes && hasBedroomSizes(draft) ? 'Added' : '';
  const value = draft.carpetArea ? `${draft.carpetArea} ${unit}` : addedValue(draft, SIZE_KEYS) || sizes;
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
      {isHome ? <ChoiceGroup legend="Open sides" options={OPEN_SIDES_OPTIONS} value={draft.openSides} onChange={(openSides) => update({ openSides })} isOptional /> : null}
      {isHome && withBedroomSizes ? <BedroomSizes draft={draft} update={update} /> : null}
    </SheetRow>
  );
}

/** What a furnished home comes with: the row opens the counting page. */
export function IncludedRow({ draft, errors, onPick }: FieldsProps & { onPick: () => void }) {
  if (!stepFields('details', draft).includes('furnishingItems')) return null;
  return (
    <RowItem>
      <DisclosureRow title="What is included" value={includedValue(draft.furnishingItems) || 'Add'} onPress={onPick} />
      <FieldError message={errors.furnishingItems} />
    </RowItem>
  );
}

export function SimilarUnits({ draft, update }: FieldsProps) {
  return (
    <ToggleCard>
      <ToggleRow label="More units like this are available" isOn={draft.hasSimilarUnits} onChange={(hasSimilarUnits) => update({ hasSimilarUnits })} />
    </ToggleCard>
  );
}
