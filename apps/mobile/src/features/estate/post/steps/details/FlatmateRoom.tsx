import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import { FLATMATE_FEATURE_OPTIONS, FLATMATE_ROOM_OPTIONS, livingAsks } from '@buybuild/utils/listing-form/post-living';
import { Icon } from '@/features/ui/Icon';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import type { FieldsProps } from '../../fields';
import { Block } from '../../parts';
import { IconTiles } from '../pricing/IconTiles';

const FEATURE_ICONS = { attached_bathroom: 'bath', ac: 'snowflake', balcony: 'balcony' } as const;

type RoomType = (typeof FLATMATE_ROOM_OPTIONS)[number]['value'];

/** The room a flatmate would take: asked only when the poster is looking for one, as on the website. */
export function FlatmateRoom({ draft, update }: Pick<FieldsProps, 'draft' | 'update'>) {
  if (!livingAsks(draft).flatmates) return null;

  return (
    <View style={styles.room}>
      <View style={styles.cards} accessibilityRole="radiogroup" accessibilityLabel="Room on offer">
        {FLATMATE_ROOM_OPTIONS.map((option) => (
          <RoomCard
            key={option.value}
            type={option.value}
            label={option.label}
            isOn={draft.flatmateRoomType === option.value}
            onPress={() => update({ flatmateRoomType: option.value })}
          />
        ))}
      </View>
      <Block title="The room has" isOptional>
        <IconTiles
          legend="The room has"
          options={FLATMATE_FEATURE_OPTIONS}
          icons={FEATURE_ICONS}
          values={draft.flatmateRoomFeatures}
          onChange={(flatmateRoomFeatures) => update({ flatmateRoomFeatures })}
          columns={3}
        />
      </Block>
    </View>
  );
}

function RoomCard({ type, label, isOn, onPress }: { type: RoomType; label: string; isOn: boolean; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ selected: isOn, checked: isOn }}
      style={({ pressed }) => [
        styles.card,
        { backgroundColor: isOn ? c.propertiesPale : c.page, borderColor: isOn ? c.ink : c.controlLine },
        pressed && styles.pressed,
      ]}
    >
      <RoomPlan isShared={type === 'shared_room'} />
      <Text style={[textStyles.rowTitle, styles.centre, { color: c.ink }]}>{label}</Text>
      {isOn ? (
        <View style={[styles.check, { backgroundColor: c.ink }]}>
          <Icon name="check" size={18} color={c.onInk} />
        </View>
      ) : null}
    </Pressable>
  );
}

/** The room seen from above: its door, and one bed or two. */
function RoomPlan({ isShared }: { isShared: boolean }) {
  const c = useColors();
  return (
    <Svg width={106} height={76} viewBox="0 0 128 92" fill="none" stroke={c.ink} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round">
      <Path d="M78 88H4V4h120v84h-16" fill={c.page} />
      <Path d="M78 88a30 30 0 0 1 30-28v28" />
      {(isShared ? [16, 58] : [16]).map((x) => (
        <Bed key={x} x={x} />
      ))}
    </Svg>
  );
}

function Bed({ x }: { x: number }) {
  const c = useColors();
  return (
    <>
      <Rect x={x} y={16} width={34} height={40} rx={5} fill={c.properties} />
      <Rect x={x + 6} y={21} width={22} height={11} rx={3.5} fill={c.page} />
      <Path d={`M${x} 37h34`} />
    </>
  );
}

const styles = StyleSheet.create({
  room: { gap: 28 },
  cards: { flexDirection: 'row', gap: 10 },
  card: {
    flex: 1,
    minHeight: 164,
    paddingTop: 24,
    paddingHorizontal: 8,
    paddingBottom: 16,
    gap: 14,
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 2,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  centre: { textAlign: 'center' },
  check: { position: 'absolute', top: 10, right: 10, width: 26, height: 26, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  pressed: { transform: [{ scale: 0.97 }] },
});
