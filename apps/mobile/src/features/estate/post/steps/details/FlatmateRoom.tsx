import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import { FLATMATE_FEATURE_OPTIONS, FLATMATE_ROOM_OPTIONS, livingAsks } from '@buybuild/utils/listing-form/post-living';
import { Icon } from '@/features/ui/Icon';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { CheckGroup, type FieldsProps } from '../../fields';
import { Block } from '../../parts';
import { named } from '../../rowValues';
import { Available } from './MoreDetails';

const FEATURES = named(FLATMATE_FEATURE_OPTIONS, { attached_bathroom: 'Own bathroom' });

type RoomType = (typeof FLATMATE_ROOM_OPTIONS)[number]['value'];

/** The room a flatmate would take: asked only when the poster is looking for one, as on the website. */
export function FlatmateRoom(fields: FieldsProps) {
  const { draft, update } = fields;
  if (!livingAsks(draft).flatmates) return null;

  return (
    <>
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
      <Block>
        <CheckGroup legend="The room has" options={FEATURES} values={draft.flatmateRoomFeatures} onChange={(flatmateRoomFeatures) => update({ flatmateRoomFeatures })} />
        <Available {...fields} />
      </Block>
    </>
  );
}

function RoomCard({ type, label, isOn, onPress }: { type: RoomType; label: string; isOn: boolean; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ checked: isOn }}
      style={({ pressed }) => [
        styles.card,
        { backgroundColor: isOn ? c.tint : c.page, borderColor: isOn ? c.accent : c.controlLine },
        isOn && styles.on,
        pressed && styles.pressed,
      ]}
    >
      <View style={[styles.plan, { backgroundColor: isOn ? c.page : c.tint }]}>
        <RoomPlan isShared={type === 'shared_room'} />
      </View>
      <View style={styles.name}>
        <Text style={[textStyles.label, styles.words, { color: c.ink }]}>{label}</Text>
        {isOn ? <Icon name="check" size={18} color={c.ink} /> : null}
      </View>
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
      <Rect x={x} y={16} width={34} height={40} rx={5} fill={c.tint} />
      <Rect x={x + 6} y={21} width={22} height={11} rx={3.5} fill={c.page} />
      <Path d={`M${x} 37h34`} />
    </>
  );
}

const styles = StyleSheet.create({
  cards: { flexDirection: 'row', gap: 10 },
  card: { flex: 1, padding: 6, borderWidth: 1, borderRadius: radius.card, borderCurve: 'continuous' },
  // The thicker line takes its room from the padding, so nothing moves.
  on: { borderWidth: 2, padding: 5 },
  plan: { height: 110, borderRadius: radius.control, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center' },
  name: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 4, paddingVertical: 8 },
  words: { flex: 1 },
  pressed: { transform: [{ scale: 0.97 }] },
});
