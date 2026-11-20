import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, StyleSheet, View } from 'react-native';
import { useColors } from '@/lib/useColors';
import { radius } from '@/lib/theme';

export interface LoadingSkeletonProps {
  /** What a screen reader hears: "Loading homes". */
  label: string;
  /** The shape of the real cards it stands in for; small is a carousel row. */
  variant: 'full' | 'row' | 'small';
  count?: number;
}

const PULSE_MS = 900;
const DIM = 0.45;

/**
 * Loading, from screen 22: grey blocks shaped like the cards that are coming,
 * not a spinner. They pulse only while Reduce Motion is off.
 */
export function LoadingSkeleton({ label, variant, count = 3 }: LoadingSkeletonProps) {
  const c = useColors();
  // Made once and kept; state, not a ref, because render reads it.
  const [opacity] = useState(() => new Animated.Value(1));
  const [isReduceMotion, setReduceMotion] = useState(true);

  useEffect(() => {
    let isMounted = true;
    AccessibilityInfo.isReduceMotionEnabled().then((value) => isMounted && setReduceMotion(value));
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => {
      isMounted = false;
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    if (isReduceMotion) {
      opacity.setValue(1);
      return;
    }
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: DIM, duration: PULSE_MS, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 1, duration: PULSE_MS, useNativeDriver: true }),
      ]),
    );
    pulse.start();
    return () => pulse.stop();
  }, [isReduceMotion, opacity]);

  const block = { backgroundColor: c.surfaceDim };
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
        <Animated.View
          key={index}
          style={[styles.card, { borderColor: c.border, opacity }, isRow && styles.row, isSmall && styles.small]}
        >
          <View style={[isRow ? styles.rowMedia : styles.topMedia, block]} />
          <View style={styles.lines}>
            <View style={[styles.line, styles.wide, block]} />
            <View style={[styles.line, styles.mid, block]} />
            <View style={[styles.line, styles.short, block]} />
          </View>
        </Animated.View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: 16 },
  card: { borderWidth: 1, borderRadius: radius.card, borderCurve: 'continuous', overflow: 'hidden' },
  row: { flexDirection: 'row' },
  carousel: { flexDirection: 'row', overflow: 'hidden' },
  small: { width: 248 },
  topMedia: { aspectRatio: 4 / 3 },
  rowMedia: { width: 112, height: 112 },
  lines: { flex: 1, padding: 12, gap: 8 },
  line: { height: 12, borderRadius: 6 },
  wide: { width: '80%' },
  mid: { width: '55%' },
  short: { width: '35%' },
});
