import { StyleSheet, Text, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import type { PgRoomCard } from '@buybuild/utils/listing-highlights';
import type { IconName } from '@/features/ui/Icon';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { IconTiles, Section } from './parts';

/** A PG's kinds of room, each with a bed drawn for every person sharing it. The cheapest is filled. */
export function PgRooms({ rooms }: { rooms: readonly PgRoomCard[] }) {
  const c = useColors();
  if (rooms.length === 0) return null;
  return (
    <Section title="Rooms and beds">
      <View style={styles.rooms}>
        {rooms.map((room, index) => (
          <View key={room.key} style={[styles.room, { backgroundColor: c.page, borderColor: c.line }]} accessible>
            <View style={[styles.beds, { backgroundColor: index === 0 ? c.properties : c.propertiesPale }]}>
              {/* Four stand two by two: in one line they do not fit a small phone. */}
              <View style={[styles.bedSet, room.sharing > 3 && styles.twoByTwo]}>
                {Array.from({ length: room.sharing }, (_, bed) => (
                  <Bed key={bed} />
                ))}
              </View>
            </View>
            <View style={styles.words}>
              <Text style={[textStyles.labelSmall, { color: c.ink }]}>{room.title}</Text>
              <Text style={[textStyles.titleSmall, { color: c.ink }]}>
                {room.rent} <Text style={[textStyles.note, { color: c.muted }]}>a bed</Text>
              </Text>
              {room.details ? <Text style={[textStyles.note, styles.details, { color: c.muted }]}>{room.details}</Text> : null}
              {room.deposit ? <Text style={[textStyles.note, { color: c.muted }]}>Deposit {room.deposit}</Text> : null}
              {room.bedsFree ? <Text style={[textStyles.noteStrong, styles.free, { color: c.ink }]}>{room.bedsFree}</Text> : null}
            </View>
          </View>
        ))}
      </View>
    </Section>
  );
}

const BED = { width: 26, height: 52 };
const BED_GAP = 6;

function Bed() {
  const c = useColors();
  return (
    <Svg width={BED.width} height={BED.height} viewBox="0 0 26 52">
      <Rect x={1.5} y={1.5} width={23} height={49} rx={6} fill={c.page} stroke={c.ink} strokeWidth={2} />
      <Rect x={6} y={6} width={14} height={9} rx={3} fill={c.ink} />
      <Path d="M2 23h22" stroke={c.ink} strokeWidth={2} />
    </Svg>
  );
}

const INCLUDE_ICONS: Record<string, IconName> = {
  Laundry: 'washingMachine',
  Electricity: 'bolt',
  Water: 'water',
  'Wi-Fi': 'wifi',
  Housekeeping: 'broom',
  'DTH / cable': 'cableTv',
};

/** What the rent covers, on a tinted band from edge to edge: `bleed` is the page's side padding. */
export function RentIncludes({ includes, bleed }: { includes: readonly string[]; bleed: { left: number; right: number } }) {
  const c = useColors();
  if (includes.length === 0) return null;
  // Anything that is not one of the named extras is the meals.
  const tiles = includes.map((label) => ({ label, icon: INCLUDE_ICONS[label] ?? 'meals' }));
  return (
    <View
      style={[
        styles.band,
        { backgroundColor: c.propertiesPale, marginLeft: -bleed.left, marginRight: -bleed.right, paddingLeft: bleed.left, paddingRight: bleed.right },
      ]}
    >
      <Section title="Rent includes" isFlush>
        <IconTiles tiles={tiles} columns={2} isOnTint />
      </Section>
    </View>
  );
}

const styles = StyleSheet.create({
  rooms: { gap: 10 },
  room: { flexDirection: 'row', overflow: 'hidden', borderWidth: 1, borderRadius: radius.card, borderCurve: 'continuous' },
  beds: { width: '33%', minHeight: 124, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  bedSet: { flexDirection: 'row', justifyContent: 'center', gap: BED_GAP },
  twoByTwo: { width: BED.width * 2 + BED_GAP, flexWrap: 'wrap', paddingVertical: 10 },
  words: { flex: 1, paddingVertical: 14, paddingLeft: 16, paddingRight: 14 },
  details: { marginTop: 2 },
  free: { marginTop: 6 },
  band: { marginTop: 36, paddingTop: 20, paddingBottom: 24 },
});
