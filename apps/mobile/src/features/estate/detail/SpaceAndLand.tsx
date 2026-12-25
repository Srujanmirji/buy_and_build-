import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Rect } from 'react-native-svg';
import type { OfficeSpace } from '@buybuild/utils/listing-highlights';
import { FactRows } from '@/features/ui/FactRows';
import { Icon } from '@/features/ui/Icon';
import { radius, scale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import type { Fact } from './detailModel';
import { Grid, Section } from './parts';

/** A commercial space: its seats large, and the things in it that are counted. */
export function SpaceSection({ space }: { space: OfficeSpace }) {
  const c = useColors();
  return (
    <Section title="About the space">
      <View style={[styles.space, { backgroundColor: c.propertiesPale }]}>
        {space.seats ? (
          <View style={styles.seats}>
            <View style={styles.seatWords} accessible>
              <Text style={[textStyles.display, { color: c.ink }]} numberOfLines={1} adjustsFontSizeToFit>
                {space.seats}
              </Text>
              <Text style={[textStyles.label, { color: c.ink }]}>Seats</Text>
            </View>
            <SeatPicture />
          </View>
        ) : null}
        {space.counts.length > 0 ? (
          <Grid
            items={space.counts}
            columns={3}
            gap={12}
            rowGap={28}
            render={({ value, label }) => (
              <View accessible accessibilityLabel={`${value} ${label}`}>
                <Text style={[textStyles.title, { color: c.ink }]}>{value}</Text>
                <Text style={[textStyles.note, { color: c.ink }]}>{label}</Text>
              </View>
            )}
          />
        ) : null}
      </View>
    </Section>
  );
}

const SEATS = 15;
const FILLED = 13;

/** A picture of desks, not a count: the figure beside it says how many. */
function SeatPicture() {
  const c = useColors();
  return (
    <Svg width={112} height={62} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {Array.from({ length: SEATS }, (_, seat) => (
        <Rect
          key={seat}
          x={1 + (seat % 5) * 23}
          y={1 + Math.floor(seat / 5) * 22}
          width={17}
          height={16}
          rx={4}
          fill={seat < FILLED ? c.ink : 'none'}
          stroke={c.ink}
          strokeWidth={2}
        />
      ))}
    </Svg>
  );
}

/** A plot: how many floors may go up, beside what it is connected to. */
export function LandSection({ floors, rows }: { floors: number | null | undefined; rows: readonly Fact[] }) {
  const c = useColors();
  // Large text asks for more room, so the two then stack rather than squeeze.
  const wide = scale * Math.max(1, useWindowDimensions().fontScale);
  if (!floors && rows.length === 0) return null;
  return (
    <Section title="The land">
      <View style={styles.land}>
        {floors ? (
          <View style={[styles.floors, { flexBasis: 140 * wide, backgroundColor: c.propertiesPale }]} accessible accessibilityLabel={`${floors} floors allowed to build`}>
            <Icon name="floors" size={34} color={c.ink} />
            <Text style={[textStyles.display, styles.count, { color: c.ink }]}>{floors}</Text>
            <Text style={[textStyles.labelSmall, { color: c.ink }]}>{floors === 1 ? 'Floor' : 'Floors'} allowed to build</Text>
          </View>
        ) : null}
        {rows.length > 0 ? (
          <View style={[styles.services, { flexBasis: 190 * wide }]}>
            <FactRows facts={rows} />
          </View>
        ) : null}
      </View>
    </Section>
  );
}

const styles = StyleSheet.create({
  space: { padding: 20, paddingBottom: 18, gap: 38, borderRadius: radius.card, borderCurve: 'continuous' },
  seats: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 },
  seatWords: { flexShrink: 1 },
  land: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'stretch', gap: 10 },
  floors: { flexGrow: 1, padding: 16, borderRadius: radius.card, borderCurve: 'continuous' },
  count: { marginTop: 12 },
  services: { flexGrow: 1.35 },
});
