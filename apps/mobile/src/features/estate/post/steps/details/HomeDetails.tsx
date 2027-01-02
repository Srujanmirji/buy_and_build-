import type { FieldsProps } from '../../fields';
import { Block, TipCard } from '../../parts';
import { bedroomsShown } from '../../rowValues';
import { AreaField, MoreAreas, UnitField } from './AreaField';
import { BedroomSizes } from './BedroomSizes';
import { CountRow, Counts } from './CountRow';
import { FlatmateRoom } from './FlatmateRoom';
import { FurnishingField } from './FurnishingField';
import { Condition, FloorType, Floors, Kitchen, MoveInCard, OpenSides, Ownership, Parking, Road, SimilarUnits } from './MoreDetails';

/** The shared options stop at 9, which means nine or more. */
const MOST_BEDROOMS = 9;
/** The API refuses more bathrooms or balconies. */
const MOST_ROOMS = 50;

export type BoardProps = FieldsProps & { onPick: () => void };

/** A house or flat (PostDetails): the area, the rooms counted, then what buyers compare. */
export function HomeDetails({ onPick, ...fields }: BoardProps) {
  return (
    <>
      <Block>
        <AreaField label="Built-up area" hint="Rooms and walls together" {...fields} />
        <UnitField legend="Measured in" count={3} {...fields} />
        <MoreAreas {...fields} />
      </Block>
      <Block title="Rooms">
        <Rooms {...fields} />
        <BedroomSizes {...fields} />
      </Block>
      <Block title="Furnishing">
        <FurnishingField {...fields} onPick={onPick} />
        <Kitchen {...fields} />
        <FloorType {...fields} />
      </Block>
      <Block title="Parking">
        <Parking legend="What can be parked?" {...fields} />
      </Block>
      <MoveInCard {...fields} />
      {fields.draft.purpose === 'sale' ? (
        <Block title="Papers">
          <Ownership {...fields} />
        </Block>
      ) : null}
      <Block title="Building and road" isOptional>
        <Surroundings {...fields} />
      </Block>
    </>
  );
}

function Surroundings(fields: FieldsProps) {
  return (
    <>
      <Floors {...fields} />
      <Road {...fields} />
      <OpenSides {...fields} />
      <SimilarUnits label={fields.draft.purpose === 'sale' ? 'More homes like this for sale' : 'More homes like this to rent'} detail="Same size, same building" {...fields} />
    </>
  );
}

/** A room for a flatmate (PostFlatmate): the room on offer comes first, then the home round it. */
export function FlatmateDetails({ onPick, ...fields }: BoardProps) {
  return (
    <>
      <FlatmateRoom {...fields} />
      <Block title="The whole home">
        <AreaField label="Built-up area" {...fields} />
        <UnitField legend="Measured in" count={3} {...fields} />
        <Rooms {...fields} />
        <BedroomSizes {...fields} />
      </Block>
      <Block title="Inside">
        <FurnishingField {...fields} onPick={onPick} />
        <Kitchen {...fields} />
        <Parking legend="Parking" {...fields} />
      </Block>
      <Block title="Building" isOptional>
        <Condition {...fields} />
        <MoreAreas {...fields} />
        <FloorType {...fields} />
        <Surroundings {...fields} />
      </Block>
      <TipCard icon="rupee" title="Rent comes next">
        In step 4, enter only what your flatmate will pay.
      </TipCard>
    </>
  );
}

function Rooms({ draft, errors, update }: FieldsProps) {
  return (
    <Counts>
      <CountRow
        label="Bedrooms"
        value={draft.bedrooms}
        shown={bedroomsShown(draft.bedrooms)}
        onChange={(bedrooms) => update({ bedrooms })}
        max={MOST_BEDROOMS}
        error={errors.bedrooms}
        isRequired
      />
      <CountRow label="Bathrooms" value={draft.bathrooms} onChange={(bathrooms) => update({ bathrooms })} max={MOST_ROOMS} />
      <CountRow label="Balconies" value={draft.balconies} onChange={(balconies) => update({ balconies })} max={MOST_ROOMS} />
    </Counts>
  );
}
