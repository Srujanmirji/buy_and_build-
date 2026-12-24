import { StyleSheet, View } from 'react-native';
import { FLATMATE_FEATURE_OPTIONS, FLATMATE_ROOM_OPTIONS, livingAsks } from '@buybuild/utils/listing-form/post-living';
import { CheckGroup, ChoiceGroup, type FieldsProps } from '../../fields';

/** The room a flatmate would take: asked only when the poster is looking for one, as on the website. */
export function FlatmateRoom({ draft, update }: Pick<FieldsProps, 'draft' | 'update'>) {
  if (!livingAsks(draft).flatmates) return null;

  return (
    <View style={styles.room}>
      <ChoiceGroup
        legend="Room on offer"
        options={FLATMATE_ROOM_OPTIONS}
        value={draft.flatmateRoomType}
        onChange={(flatmateRoomType) => update({ flatmateRoomType })}
        isOptional
      />
      <CheckGroup
        legend="The room has"
        options={FLATMATE_FEATURE_OPTIONS}
        values={draft.flatmateRoomFeatures}
        onChange={(flatmateRoomFeatures) => update({ flatmateRoomFeatures })}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  room: { gap: 32 },
});
