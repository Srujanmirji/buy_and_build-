import { StyleSheet, Text, View } from 'react-native';
import {
  CURRENT_BUSINESS_SUGGESTIONS,
  HUB_OPTIONS,
  IDEAL_FOR_SUGGESTIONS,
  PANTRY_OPTIONS,
  ZONE_OPTIONS,
  branchAsks,
  buildingTypeOptions,
} from '@buybuild/utils/listing-form/post-branches';
import { YES_NO, digits } from '@buybuild/utils/listing-form/post-inputs';
import { CutOut } from '@/features/ui/CutOut';
import { NumberField } from '@/features/ui/NumberField';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { ChoiceGroup, Field, FieldError, type FieldsProps } from '../../fields';
import { Block, PalePanel, RowCard } from '../../parts';
import { labelOf, labelsOf } from '../../rowValues';
import { RowGroup, SheetRow } from '../../SheetRow';
import { AreaField } from './AreaField';
import { CountRow } from './CountRow';
import { CountTile, TileRow } from './CountTile';
import { FurnishingField } from './FurnishingField';
import type { BoardProps } from './HomeDetails';
import { AvailableRow, ConditionRow, IncludedRow, KitchenRow, OwnershipRow, ParkingRow, Possession, SimilarUnits, SizesRow } from './MoreDetails';
import { TagPicker } from './TagPicker';

/**
 * An office, and every commercial kind that is not a shop (PostCommercial):
 * the website's CommercialProfile. Each question is asked only of the kinds it
 * fits. The shop's board shares the parts below.
 */

export const SPACE_LIFT = 64;

export function SpaceDetails({ onPick, ...fields }: BoardProps) {
  const ask = branchAsks(fields.draft);
  return (
    <>
      <OverlapCard lift={SPACE_LIFT}>
        <AreaField label="Built-up area" {...fields} />
      </OverlapCard>
      <View style={styles.sections}>
        {ask.office ? <Seats {...fields} /> : null}
        <Rooms {...fields} />
        <Pantry {...fields} />
        <Lifts {...fields} />
        {ask.office ? <Hub {...fields} /> : null}
        <FurnishingField {...fields} onPick={onPick} />
        <Possession {...fields} />
        <RowGroup title="About the space">
          <BuildingTypeRow {...fields} />
          <ZoneRow {...fields} />
          <KitchenRow {...fields} />
          <ParkingRow {...fields} />
          <CeilingRow {...fields} />
          <GoodForRow {...fields} />
          <ConditionRow {...fields} />
          <CurrentBusinessRow {...fields} />
          <OwnershipRow {...fields} />
          <AvailableRow {...fields} />
          <SizesRow {...fields} />
          <IncludedRow {...fields} onPick={onPick} />
        </RowGroup>
        {ask.office ? <Papers {...fields} /> : null}
        <SimilarUnits {...fields} />
      </View>
    </>
  );
}

function Seats({ draft, errors, update }: FieldsProps) {
  const c = useColors();
  return (
    <PalePanel>
      <View style={styles.seatsHead}>
        <View style={styles.seatsWords}>
          <Text style={[textStyles.titleSmall, { color: c.ink }]} accessibilityRole="header">
            Seats
          </Text>
          <Text style={[textStyles.bodySmall, { color: c.ink }]}>How many people can work here. Optional.</Text>
        </View>
        <View style={styles.picture}>
          <CutOut name="officeCut" height={132} />
        </View>
      </View>
      <View style={[styles.seats, { backgroundColor: c.page }]}>
        {(['seatsMin', 'seatsMax'] as const).map((key) => (
          <View key={key} style={styles.half}>
            <NumberField
              label={key === 'seatsMin' ? 'Seats, from' : 'Seats, to'}
              kind="number"
              value={draft[key]}
              onChangeText={(text) => update({ [key]: digits(text, 5) })}
              hasError={Boolean(errors[key])}
            />
            <FieldError message={errors[key]} />
          </View>
        ))}
      </View>
    </PalePanel>
  );
}

type TileKey = 'cabins' | 'meetingRooms' | 'privateWashrooms' | 'sharedWashrooms';

/** Cabins and meeting rooms for an office, and everyone's washrooms. */
function Rooms(fields: FieldsProps) {
  const isOffice = branchAsks(fields.draft).office;
  return (
    <Block title={isOffice ? 'Rooms' : 'Washrooms'} isOptional>
      <View style={styles.tiles}>
        {isOffice ? (
          <TileRow>
            <Tile {...fields} name="cabins" label="Cabins" />
            <Tile {...fields} name="meetingRooms" label="Meeting rooms" />
          </TileRow>
        ) : null}
        <Washrooms {...fields} />
      </View>
    </Block>
  );
}

function Tile({ draft, errors, update, name, label }: FieldsProps & { name: TileKey; label: string }) {
  return <CountTile isTyped label={label} value={draft[name]} onChange={(value) => update({ [name]: value })} max={999} error={errors[name]} />;
}

export function Washrooms(fields: FieldsProps) {
  return (
    <TileRow>
      <Tile {...fields} name="privateWashrooms" label="Private washrooms" />
      <Tile {...fields} name="sharedWashrooms" label="Shared washrooms" />
    </TileRow>
  );
}

export function Pantry({ draft, update }: FieldsProps) {
  return branchAsks(draft).pantry ? (
    <ChoiceGroup legend="Pantry" isSegmented options={PANTRY_OPTIONS} value={draft.pantry} onChange={(pantry) => update({ pantry })} isOptional />
  ) : null;
}

const LIFTS = [
  ['passengerLifts', 'Passenger lifts'],
  ['serviceLifts', 'Service lifts'],
  ['staircases', 'Staircases'],
] as const;

export function Lifts({ draft, errors, update }: FieldsProps) {
  return (
    <Block title="Lifts and stairs" isOptional>
      <RowCard>
        {LIFTS.map(([key, label]) => (
          <CountRow key={key} isTyped label={label} value={draft[key]} onChange={(value) => update({ [key]: value })} max={99} error={errors[key]} />
        ))}
      </RowCard>
    </Block>
  );
}

function Hub({ draft, update }: FieldsProps) {
  return (
    <ChoiceGroup
      legend="In an IT park or business park?"
      isSegmented
      options={HUB_OPTIONS}
      value={draft.locationHub}
      onChange={(locationHub) => update({ locationHub })}
      isOptional
    />
  );
}

export function BuildingType({ draft, update }: FieldsProps) {
  return (
    <ChoiceGroup
      legend="Type of building"
      options={buildingTypeOptions(draft.propertyType)}
      value={draft.buildingType}
      onChange={(buildingType) => update({ buildingType })}
      isOptional
    />
  );
}

function BuildingTypeRow(fields: FieldsProps) {
  return (
    <SheetRow title="Type of building" value={labelOf(buildingTypeOptions(fields.draft.propertyType), fields.draft.buildingType)}>
      <BuildingType {...fields} />
    </SheetRow>
  );
}

export function ZoneRow({ draft, update }: FieldsProps) {
  return branchAsks(draft).zone ? (
    <SheetRow title="Zone" value={labelOf(ZONE_OPTIONS, draft.zoneType)}>
      <ChoiceGroup legend="Zone" options={ZONE_OPTIONS} value={draft.zoneType} onChange={(zoneType) => update({ zoneType })} isOptional />
    </SheetRow>
  ) : null;
}

function CeilingRow({ draft, errors, update }: FieldsProps) {
  return branchAsks(draft).ceiling ? (
    <SheetRow title="Ceiling height" value={draft.ceilingHeightFt && `${draft.ceilingHeightFt} ft`} error={errors.ceilingHeightFt}>
      <Field
        label="Ceiling height"
        keyboardType="number-pad"
        value={draft.ceilingHeightFt}
        onChangeText={(text) => update({ ceilingHeightFt: digits(text, 3) })}
        suffix="ft"
        error={errors.ceilingHeightFt}
        isOptional
      />
    </SheetRow>
  ) : null;
}

export function GoodFor({ draft, errors, update }: FieldsProps) {
  return (
    <TagPicker
      legend="Good for"
      addLabel="Something else it is good for"
      suggestions={IDEAL_FOR_SUGGESTIONS}
      values={draft.idealFor}
      onChange={(idealFor) => update({ idealFor })}
      error={errors.idealFor}
    />
  );
}

/** "Retail + 2 more": a tag of the poster's own has no label but itself. */
const tagLine = (tags: string[]) => labelsOf(tags.map((tag) => ({ value: tag, label: tag })), tags);

function GoodForRow(fields: FieldsProps) {
  return (
    <SheetRow title="Good for" value={tagLine(fields.draft.idealFor)} error={fields.errors.idealFor}>
      <GoodFor {...fields} />
    </SheetRow>
  );
}

export function CurrentBusinessRow({ draft, errors, update }: FieldsProps) {
  return branchAsks(draft).currentBusiness ? (
    <SheetRow title="What runs here now?" value={tagLine(draft.currentBusiness)} error={errors.currentBusiness}>
      <TagPicker
        legend="What runs here now?"
        addLabel="Another business that runs here"
        suggestions={CURRENT_BUSINESS_SUGGESTIONS}
        values={draft.currentBusiness}
        onChange={(currentBusiness) => update({ currentBusiness })}
        error={errors.currentBusiness}
      />
    </SheetRow>
  ) : null;
}

function Papers({ draft, update }: FieldsProps) {
  const interiors = draft.purpose === 'rent' ? 'Open to changing the interiors for a tenant' : 'Open to changing the interiors for a buyer';
  const rows = [
    ['hasFireNoc', 'Fire NOC certified'],
    ['hasOccupancyCertificate', 'Occupancy certificate'],
    ['willModifyInteriors', interiors],
  ] as const;
  return (
    <RowGroup title="Papers and changes">
      {rows.map(([key, title]) => (
        <SheetRow key={key} title={title} value={labelOf(YES_NO, draft[key])}>
          <ChoiceGroup legend={title} options={YES_NO} value={draft[key]} onChange={(value) => update({ [key]: value })} isOptional />
        </SheetRow>
      ))}
    </RowGroup>
  );
}

const styles = StyleSheet.create({
  sections: { marginTop: 32, gap: 28 },
  tiles: { gap: 8 },
  seatsHead: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 8 },
  // The picture gives way first, so the sentence is never a word to a line.
  seatsWords: { flex: 1, minWidth: 130, alignSelf: 'flex-start', gap: 6 },
  picture: { width: 184, flexShrink: 1 },
  seats: { flexDirection: 'row', gap: 10, padding: 16, borderRadius: radius.card, borderCurve: 'continuous' },
  half: { flex: 1, gap: 8 },
});
