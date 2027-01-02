import { Platform, View } from 'react-native';
import {
  OWNERSHIP_OPTIONS,
  PARKING_OPTIONS,
  POSSESSION_OPTIONS,
  ROAD_WIDTH_UNIT_OPTIONS,
  YES_NO,
  dateShown,
  dateText,
  decimal,
  digits,
  floorText,
  todayInIndia,
} from '@buybuild/utils/listing-form/post-inputs';
import { FLOORING_OPTIONS, KITCHEN_OPTIONS, OPEN_SIDES_OPTIONS } from '@buybuild/utils/listing-form/post-options';
import { asksOwnership } from '@buybuild/utils/listing-form/post-property';
import { asksCarSpaces, conditionOptions } from '@buybuild/utils/listing-form/post-terms';
import { ToggleRow } from '@/features/ui/ToggleRow';
import { CheckBox, CheckGroup, ChoiceGroup, Field, NumberInput, ReadField, fieldStyles, type FieldsProps } from '../../fields';
import { Block } from '../../parts';
import { inOrder, named } from '../../rowValues';
import { CountRow, Counts } from './CountRow';

/** The questions the kinds of property share, for each board to put in its own cards. */

const MOST_CARS = 50;
const POSSESSION = named(POSSESSION_OPTIONS, { under_construction: 'Being built' });
const CONDITIONS = { new: 'Never lived in', own_business: 'I run a business' } as const;
const FLOORING = inOrder(FLOORING_OPTIONS, ['vitrified_tiles', 'marble', 'granite', 'wooden']);
const OPEN_SIDES = named(OPEN_SIDES_OPTIONS, { '4': '4, corner' });

/** Ready or not, and the RERA number that "Being built" asks for. Asked of a sale. */
function Possession({ draft, errors, update }: FieldsProps) {
  if (draft.purpose !== 'sale') return null;
  return (
    <>
      <ChoiceGroup legend="Is it ready?" isSegmented options={POSSESSION} value={draft.possession} onChange={(possession) => update({ possession })} />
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
    </>
  );
}

export function Available({ draft, errors, update }: FieldsProps) {
  const today = todayInIndia();
  return (
    <View>
      <ReadField
        label="Free from"
        value={draft.availableFrom}
        read={dateText}
        show={dateShown}
        onChangeText={(availableFrom) => update({ availableFrom })}
        placeholder="15-01-2027"
        hint="Day, month, year."
        // iOS's number pad has no "-"; Android's numeric keyboard does, and it has no numbers-and-punctuation.
        keyboardType={Platform.select({ ios: 'numbers-and-punctuation', default: 'numeric' })}
        error={errors.availableFrom}
      />
      {/* Ticked only by today's date, so unticking never wipes a date typed in. */}
      <CheckBox label="Free now" checked={draft.availableFrom === today} onChange={(checked) => update({ availableFrom: checked ? today : '' })} />
    </View>
  );
}

export function Condition({ draft, update }: FieldsProps) {
  const conditions = named(conditionOptions(draft), CONDITIONS);
  return conditions.length > 0 ? (
    <ChoiceGroup legend="What is it now?" options={conditions} value={draft.currentCondition} onChange={(currentCondition) => update({ currentCondition })} />
  ) : null;
}

/** When a buyer or a tenant can have it, and what it is until then. */
export function MoveInCard({ withCondition = true, ...fields }: FieldsProps & { withCondition?: boolean }) {
  return (
    <Block title={fields.draft.category === 'residential' ? 'When can they move in?' : 'When can they have it?'}>
      <Possession {...fields} />
      <Available {...fields} />
      {withCondition ? <Condition {...fields} /> : null}
    </Block>
  );
}

export function Kitchen({ draft, update }: FieldsProps) {
  return <ChoiceGroup legend="Kitchen" options={KITCHEN_OPTIONS} value={draft.kitchenType} onChange={(kitchenType) => update({ kitchenType })} />;
}

export function FloorType({ draft, update }: FieldsProps) {
  return (
    <CheckGroup
      legend="Flooring"
      options={FLOORING_OPTIONS}
      drawnOptions={FLOORING}
      values={draft.flooring}
      onChange={(flooring) => update({ flooring })}
      more={{ count: 4, label: 'More kinds' }}
    />
  );
}

/** What can be parked, and how many cars. */
export function Parking({ legend, draft, update }: FieldsProps & { legend: string }) {
  return (
    <>
      <ChoiceGroup legend={legend} options={PARKING_OPTIONS} value={draft.parking} onChange={(parking) => update({ parking })} />
      {asksCarSpaces(draft) ? (
        <Counts>
          <CountRow isTyped label="Covered car spaces" value={draft.coveredParking} onChange={(coveredParking) => update({ coveredParking })} max={MOST_CARS} />
          <CountRow isTyped label="Open car spaces" value={draft.openParking} onChange={(openParking) => update({ openParking })} max={MOST_CARS} />
        </Counts>
      ) : null}
    </>
  );
}

/** Asked of a sale, and of commercial space for rent; a loan only of a sale. */
export function Ownership({ draft, update }: FieldsProps) {
  if (!asksOwnership(draft)) return null;
  return (
    <>
      <ChoiceGroup legend="Ownership" options={OWNERSHIP_OPTIONS} value={draft.ownershipType} onChange={(ownershipType) => update({ ownershipType })} />
      {draft.purpose === 'sale' ? (
        <ChoiceGroup legend="Is there a loan on it?" isSegmented options={YES_NO} value={draft.isUnderLoan} onChange={(isUnderLoan) => update({ isUnderLoan })} />
      ) : null}
    </>
  );
}

export function Floors({ draft, errors, update }: FieldsProps) {
  return (
    <View style={fieldStyles.row}>
      <View style={fieldStyles.half}>
        <Field
          label="Your floor"
          value={draft.floor}
          onChangeText={(text) => update({ floor: floorText(text) })}
          autoCapitalize="characters"
          autoCorrect={false}
          hint="G for the ground floor"
          error={errors.floor}
        />
      </View>
      <View style={fieldStyles.half}>
        <Field label="Floors in all" keyboardType="number-pad" value={draft.totalFloors} onChangeText={(text) => update({ totalFloors: digits(text, 3) })} error={errors.totalFloors} />
      </View>
    </View>
  );
}

export function Road({ draft, errors, update }: FieldsProps) {
  return (
    <>
      <NumberInput
        label="Road in front"
        value={draft.roadWidth}
        onChangeText={(text) => update({ roadWidth: decimal(text) })}
        suffix={draft.roadWidthUnit === 'm' ? 'metres wide' : 'feet wide'}
        error={errors.roadWidth}
      />
      <ChoiceGroup legend="Road measured in" isSegmented options={ROAD_WIDTH_UNIT_OPTIONS} value={draft.roadWidthUnit} onChange={(roadWidthUnit) => update({ roadWidthUnit })} />
    </>
  );
}

export function OpenSides({ draft, update }: FieldsProps) {
  return <ChoiceGroup legend="Open sides" options={OPEN_SIDES} value={draft.openSides} onChange={(openSides) => update({ openSides })} />;
}

export function SimilarUnits({ label, detail, draft, update }: FieldsProps & { label: string; detail: string }) {
  return <ToggleRow label={label} detail={detail} isOn={draft.hasSimilarUnits} onChange={(hasSimilarUnits) => update({ hasSimilarUnits })} />;
}
