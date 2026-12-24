import { StyleSheet, View } from 'react-native';
import { useColors } from '@/lib/useColors';
import { radius } from '@/lib/theme';

export interface LoadingSkeletonProps {
  /** What a screen reader hears: "Loading homes". */
  label: string;
  /** The shape of the real cards it stands in for; small is a carousel row. */
  variant: 'full' | 'row' | 'small';
  count?: number;
}

/**
 * Loading: grey blocks shaped like the cards that are coming, not a spinner.
 * They stay still, as the design draws them.
 */
export function LoadingSkeleton({ label, variant, count = 3 }: LoadingSkeletonProps) {
  const c = useColors();
  const block = { backgroundColor: c.surface };
  const isRow = variant === 'row';
  const isSmall = variant === 'small';

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      style={[styles.list, isSmall && styles.carousel]}
    >
      {Array.from({ length: count }, (_, index) => (
        <View key={index} style={[isRow && styles.row, isSmall && styles.small]}>
          <View style={[isRow ? styles.rowMedia : styles.topMedia, block]} />
          <View style={[styles.lines, isRow && styles.rowLines]}>
            <View style={[styles.line, isRow ? styles.heading : styles.title, styles.wide, block]} />
            <View style={[styles.line, styles.mid, block]} />
            <View style={[styles.line, styles.short, block]} />
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: 24 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  carousel: { flexDirection: 'row', overflow: 'hidden', gap: 16 },
  small: { width: 248 },
  topMedia: { aspectRatio: 4 / 3, borderRadius: radius.card, borderCurve: 'continuous' },
  rowMedia: { width: 96, height: 96, borderRadius: radius.control, borderCurve: 'continuous' },
  lines: { paddingTop: 16, gap: 8 },
  rowLines: { flex: 1, paddingTop: 0 },
  line: { height: 14, borderRadius: radius.pill },
  title: { height: 24 },
  heading: { height: 18 },
  wide: { width: '80%' },
  mid: { width: '55%' },
  short: { width: '35%' },
});
