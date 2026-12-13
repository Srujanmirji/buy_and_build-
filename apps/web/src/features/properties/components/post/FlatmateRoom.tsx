import { FLATMATE_FEATURE_OPTIONS, FLATMATE_ROOM_OPTIONS, livingAsks } from '@buybuild/utils/listing-form/post-living';
import type { StepProps } from './BasicsStep';
import { CheckGroup, ChoiceGroup } from './PostFields';

/** The room a flatmate would take: asked only when the poster is looking for one. */
export function FlatmateRoom({ draft, update }: Pick<StepProps, 'draft' | 'update'>) {
  if (!livingAsks(draft).flatmates) return null;

  return (
    <>
      <ChoiceGroup
        name="flatmate-room"
        legend="Room on offer"
        options={FLATMATE_ROOM_OPTIONS}
        value={draft.flatmateRoomType}
        onChange={(flatmateRoomType) => update({ flatmateRoomType })}
        optional
      />
      <CheckGroup
        name="flatmate-room-features"
        legend="The room has"
        options={FLATMATE_FEATURE_OPTIONS}
        values={draft.flatmateRoomFeatures}
        onChange={(flatmateRoomFeatures) => update({ flatmateRoomFeatures })}
      />
    </>
  );
}
