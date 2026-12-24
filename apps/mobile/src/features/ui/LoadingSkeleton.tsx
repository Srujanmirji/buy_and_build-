import { StyleSheet, View } from 'react-native';
import { CARD_HEIGHT, ROW_CARD_WIDTH } from '@/features/ui/PhotoCard';
import { radius, scale } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

export interface LoadingSkeletonProps {
  /** What a screen reader hears: "Loading homes". */
  label: string;
  /** The shape of the real cards it stands in for; small is a carousel row. */
  variant: 'full' | 'row' | 'small';
  count?: number;
}

/**
 * Loading: grey blocks shaped like the cards that are coming, not a spinner: a
 * photo with a white words plate, or a bordered row. They stay still, as the
 * design draws them.
 */
export function LoadingSkeleton({ label, variant, count = 3 }: LoadingSkeletonProps) {
  const c = useColors();
  const isRow = variant === 'row';
  const isSmall = variant === 'small';

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      style={[styles.list, isSmall && styles.carousel]}
    >
      {Array.from({ length: count }, (_, index) =>
        isRow ? (
          <View
            key={index}
            style={[styles.rowCard, { backgroundColor: c.page, borderColor: c.line }]}
          >
            <View style={[styles.thumb, { backgroundColor: c.raised }]} />
            <Lines />
          </View>
        ) : (
          <View
            key={index}
            style={[
              styles.photo,
              isSmall ? styles.small : styles.full,
              { backgroundColor: c.raised },
            ]}
          >
            <View style={[styles.plate, { backgroundColor: c.page }]}>
              <Lines />
            </View>
          </View>
        ),
      )}
    </View>
  );
}

/** A title and a line under it. */
function Lines() {
  const c = useColors();
  return (
    <View style={styles.lines}>
      <View style={[styles.title, { backgroundColor: c.raised }]} />
      <View style={[styles.line, { backgroundColor: c.raised }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: 12 },
  carousel: { flexDirection: 'row', overflow: 'hidden' },
  photo: {
    justifyContent: 'flex-end',
    padding: 10,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  full: { aspectRatio: 5 / 4 },
  small: { width: ROW_CARD_WIDTH.carousel * scale, height: CARD_HEIGHT.carousel * scale },
  plate: {
    flexDirection: 'row',
    padding: 14,
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
  rowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 12,
    borderWidth: 1,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  thumb: { width: 96, height: 96, borderRadius: radius.control, borderCurve: 'continuous' },
  lines: { flex: 1, gap: 10 },
  title: { width: '55%', height: 22, borderRadius: radius.badge },
  line: { width: '80%', height: 12, borderRadius: radius.badge },
});
