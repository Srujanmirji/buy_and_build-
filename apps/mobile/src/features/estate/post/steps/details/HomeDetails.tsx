import { StyleSheet, View } from 'react-native';
import { OverlapCard } from '@/features/ui/OverlapCard';
import type { FieldsProps } from '../../fields';
import { Block } from '../../parts';
import { bedroomsShown } from '../../rowValues';
import { RowGroup } from '../../SheetRow';
import { AreaField } from './AreaField';
import { CountTile, TileRow } from './CountTile';
import { FlatmateRoom } from './FlatmateRoom';
import { FurnishingField } from './FurnishingField';
import {
  AvailableRow,
  BedroomSizesRow,
  ConditionRow,
  IncludedRow,
  KitchenRow,
  OwnershipRow,
  ParkingRow,
  Possession,
  SimilarUnits,
  SizesRow,
} from './MoreDetails';

/** The shared options stop at 9, which means nine or more. */
const MOST_BEDROOMS = 9;
const MOST_ROOMS = 99;

/** How far a home's area card, and a flatmate's room cards, reach up into the header. */
export const HOME_LIFT = 64;
export const FLATMATE_LIFT = 96;

export type BoardProps = FieldsProps & { onPick: () => void };

/** A house or flat (PostDetails): the area, the rooms counted, then what buyers compare. */
export function HomeDetails({ onPick, ...fields }: BoardProps) {
  return (
    <>
      <OverlapCard lift={HOME_LIFT}>
        <AreaField label="Built-up area" {...fields} />
      </OverlapCard>
      <View style={styles.counts}>
        <Rooms {...fields} />
      </View>
      <View style={styles.sections}>
        <FurnishingField {...fields} onPick={onPick} />
        <Possession {...fields} />
        <RowGroup title="More about it">
          <KitchenRow {...fields} />
          <ParkingRow {...fields} />
          <OwnershipRow {...fields} />
          <AvailableRow {...fields} hasCondition />
          <SizesRow {...fields} withBedroomSizes />
          <IncludedRow {...fields} onPick={onPick} />
        </RowGroup>
        <SimilarUnits {...fields} />
      </View>
    </>
  );
}

/** A room for a flatmate (PostFlatmate): the room on offer comes first, then the home round it. */
export function FlatmateDetails({ onPick, ...fields }: BoardProps) {
  return (
    <>
      <View style={{ marginTop: -FLATMATE_LIFT }}>
        <FlatmateRoom draft={fields.draft} update={fields.update} />
      </View>
      <View style={styles.sections}>
        <Block title="The whole home">
          <AreaField label="Built-up area" isSmall {...fields} />
          <Rooms {...fields} />
        </Block>
        <FurnishingField {...fields} onPick={onPick} />
        <Possession {...fields} />
        <RowGroup title="More about it">
          <AvailableRow {...fields} />
          <KitchenRow {...fields} />
          <ParkingRow {...fields} />
          <BedroomSizesRow {...fields} />
          <ConditionRow {...fields} />
          <SizesRow {...fields} />
          <IncludedRow {...fields} onPick={onPick} />
        </RowGroup>
        <SimilarUnits {...fields} />
      </View>
    </>
  );
}

function Rooms({ draft, errors, update }: FieldsProps) {
  return (
    <TileRow>
      <CountTile
        isThird
        label="Bedrooms"
        value={draft.bedrooms}
        shown={bedroomsShown(draft.bedrooms)}
        onChange={(bedrooms) => update({ bedrooms })}
        max={MOST_BEDROOMS}
        error={errors.bedrooms}
        isRequired
      />
      <CountTile isThird label="Bathrooms" value={draft.bathrooms} onChange={(bathrooms) => update({ bathrooms })} max={MOST_ROOMS} />
      <CountTile isThird label="Balconies" value={draft.balconies} onChange={(balconies) => update({ balconies })} max={MOST_ROOMS} />
    </TileRow>
  );
}

const styles = StyleSheet.create({
  counts: { marginTop: 20 },
  sections: { marginTop: 32, gap: 28 },
});
