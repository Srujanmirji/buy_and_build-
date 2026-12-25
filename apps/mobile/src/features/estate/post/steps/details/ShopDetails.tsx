import { StyleSheet, View } from 'react-native';
import { LOCATED_NEAR_OPTIONS, branchAsks } from '@buybuild/utils/listing-form/post-branches';
import { YES_NO, digits } from '@buybuild/utils/listing-form/post-inputs';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { ChoiceGroup, Field, fieldStyles, type FieldsProps } from '../../fields';
import { Block, PalePanel } from '../../parts';
import { RowGroup } from '../../SheetRow';
import { IconTiles } from '../pricing/IconTiles';
import { AreaField } from './AreaField';
import { BuildingType, CurrentBusinessRow, GoodFor, Lifts, Pantry, Washrooms, ZoneRow } from './CommercialProfile';
import { FurnishingField } from './FurnishingField';
import type { BoardProps } from './HomeDetails';
import { AvailableRow, ConditionRow, IncludedRow, KitchenRow, OwnershipRow, ParkingRow, Possession, SimilarUnits, SizesRow } from './MoreDetails';
import { OutlinedCard } from './OutlinedCard';
import { ShopFront } from './ShopFront';

export const SHOP_LIFT = 64;

const NEXT_TO_ICONS = { entrance: 'door', elevator: 'lift', stairs: 'stairs' } as const;

/** A shop or showroom (PostShop): its front first, then where it stands and who it suits. */
export function ShopDetails({ onPick, ...fields }: BoardProps) {
  const { draft, update } = fields;
  return (
    <>
      <OverlapCard lift={SHOP_LIFT}>
        <AreaField label="Built-up area" {...fields} />
      </OverlapCard>
      <View style={styles.sections}>
        <Front {...fields} />
        <Block title="Inside the building, it is next to" isOptional>
          <IconTiles
            legend="Inside the building, it is next to"
            options={LOCATED_NEAR_OPTIONS}
            icons={NEXT_TO_ICONS}
            values={draft.locatedNear}
            onChange={(locatedNear) => update({ locatedNear })}
            columns={3}
            height={104}
          />
        </Block>
        <Block title="Where it stands" isOptional>
          <OutlinedCard>
            <ChoiceGroup
              legend="Corner shop"
              isSubLegend
              isSegmented
              options={YES_NO}
              value={draft.isCornerProperty}
              onChange={(isCornerProperty) => update({ isCornerProperty })}
            />
            <ChoiceGroup
              legend="Faces the main road"
              isSubLegend
              isSegmented
              options={YES_NO}
              value={draft.isMainRoadFacing}
              onChange={(isMainRoadFacing) => update({ isMainRoadFacing })}
            />
          </OutlinedCard>
        </Block>
        <BuildingType {...fields} />
        <GoodFor {...fields} />
        <Block title="Washrooms" isOptional>
          <Washrooms {...fields} />
        </Block>
        <Pantry {...fields} />
        <Lifts {...fields} />
        <FurnishingField {...fields} onPick={onPick} />
        <Possession {...fields} />
        <RowGroup title="More about it">
          <KitchenRow {...fields} />
          <ParkingRow {...fields} />
          <ConditionRow {...fields} />
          <ZoneRow {...fields} />
          <CurrentBusinessRow {...fields} />
          <OwnershipRow {...fields} />
          <AvailableRow {...fields} />
          <SizesRow {...fields} />
          <IncludedRow {...fields} onPick={onPick} />
        </RowGroup>
        <SimilarUnits {...fields} />
      </View>
    </>
  );
}

function Front({ draft, errors, update }: FieldsProps) {
  const hasCeiling = branchAsks(draft).ceiling;
  return (
    <Block title="The shop front" isOptional>
      <PalePanel>
        <ShopFront width={draft.entranceWidthFt} height={hasCeiling ? draft.ceilingHeightFt : ''} />
        <View style={fieldStyles.row}>
          <View style={fieldStyles.half}>
            <Field
              label="Entrance width"
              keyboardType="number-pad"
              value={draft.entranceWidthFt}
              onChangeText={(text) => update({ entranceWidthFt: digits(text, 3) })}
              suffix="ft"
              error={errors.entranceWidthFt}
            />
          </View>
          {hasCeiling ? (
            <View style={fieldStyles.half}>
              <Field
                label="Ceiling height"
                keyboardType="number-pad"
                value={draft.ceilingHeightFt}
                onChangeText={(text) => update({ ceilingHeightFt: digits(text, 3) })}
                suffix="ft"
                error={errors.ceilingHeightFt}
              />
            </View>
          ) : null}
        </View>
      </PalePanel>
    </Block>
  );
}

const styles = StyleSheet.create({
  sections: { marginTop: 32, gap: 28 },
});
