import { View } from 'react-native';
import { LOCATED_NEAR_OPTIONS, branchAsks } from '@buybuild/utils/listing-form/post-branches';
import { digits } from '@buybuild/utils/listing-form/post-inputs';
import { CheckGroup, Field, YesToggle, fieldStyles, type FieldsProps } from '../../fields';
import { Block } from '../../parts';
import { AreaField, MoreAreas, UnitField } from './AreaField';
import { BuildingType, CeilingHeight, CurrentBusiness, GoodFor, Lifts, Pantry, Washrooms, Zone } from './CommercialProfile';
import { Counts } from './CountRow';
import { FurnishingField } from './FurnishingField';
import type { BoardProps } from './HomeDetails';
import { Condition, FloorType, Floors, MoveInCard, Ownership, Parking, Road, SimilarUnits } from './MoreDetails';
import { ShopFront } from './ShopFront';

/** A shop or showroom (PostShop): its front first, then where it stands and who it suits. */
export function ShopDetails({ onPick, ...fields }: BoardProps) {
  const { draft, update } = fields;
  return (
    <>
      <Front {...fields} />
      <Block title="Size">
        <AreaField label="Built-up area" {...fields} />
        <UnitField legend="Measured in" count={3} {...fields} />
        <MoreAreas {...fields} />
      </Block>
      <Block title="Where it stands">
        <View>
          <YesToggle
            label="Faces the main road"
            detail="Seen by people driving past"
            value={draft.isMainRoadFacing}
            onChange={(isMainRoadFacing) => update({ isMainRoadFacing })}
          />
          <YesToggle label="Corner shop" detail="Open on two sides" value={draft.isCornerProperty} onChange={(isCornerProperty) => update({ isCornerProperty })} />
        </View>
        <CheckGroup legend="Inside, it is next to the" options={LOCATED_NEAR_OPTIONS} values={draft.locatedNear} onChange={(locatedNear) => update({ locatedNear })} />
        <BuildingType {...fields} />
        <Zone {...fields} />
        <Floors {...fields} />
        <Road {...fields} />
      </Block>
      <Block title="Who it suits">
        <Condition {...fields} />
        <CurrentBusiness {...fields} />
        <GoodFor {...fields} />
      </Block>
      <Block title="Inside">
        <FurnishingField {...fields} onPick={onPick} />
        <FloorType {...fields} />
        <Pantry {...fields} />
        <Counts>
          <Washrooms {...fields} />
          <Lifts {...fields} />
        </Counts>
        <Parking legend="Parking" {...fields} />
      </Block>
      {draft.purpose === 'sale' ? (
        <Block title="Papers">
          <Ownership {...fields} />
        </Block>
      ) : null}
      <MoveInCard withCondition={false} {...fields} />
      <Block>
        <SimilarUnits label="I have more shops like this" detail="Same building, same size" {...fields} />
      </Block>
    </>
  );
}

function Front(fields: FieldsProps) {
  const { draft, errors, update } = fields;
  return (
    <Block title="The shop front">
      <ShopFront width={draft.entranceWidthFt} height={branchAsks(draft).ceiling ? draft.ceilingHeightFt : ''} />
      <View style={fieldStyles.row}>
        <View style={fieldStyles.half}>
          <Field
            label="Entrance width"
            keyboardType="number-pad"
            value={draft.entranceWidthFt}
            onChangeText={(text) => update({ entranceWidthFt: digits(text, 3) })}
            suffix="feet"
            error={errors.entranceWidthFt}
          />
        </View>
        <View style={fieldStyles.half}>
          <CeilingHeight {...fields} />
        </View>
      </View>
    </Block>
  );
}
