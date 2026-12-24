import type { ReactNode } from 'react';
import { StyleSheet, Text, View, useWindowDimensions, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { pageEdge, radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

/** `PhotoHero`'s, so nothing moves when the home arrives. */
const HERO_RATIO = 620 / 412;
const TEXT_RISE = 144;
/** The grey block stops this far above the words. */
const BLOCK_GAP = 20;

/** Home while its homes load: still grey blocks in the places the real things take. */
export function HomeLoading({ header }: { header: ReactNode }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const textTop = Math.round(width * HERO_RATIO) - TEXT_RISE;
  const sides = { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right };
  const block = (style: ViewStyle, color: string = c.surface) => (
    <View style={[styles.pill, { backgroundColor: color }, style]} />
  );

  return (
    // iPhone insets the scroll view below the status bar, so only there is the block pulled back up.
    <View style={{ marginTop: process.env.EXPO_OS === 'ios' ? -insets.top : 0 }}>
      <View style={[styles.hero, { height: textTop - BLOCK_GAP, backgroundColor: c.surface }]} />
      <View style={[sides, { minHeight: textTop, paddingTop: insets.top + 8 }]}>{header}</View>
      <View accessible accessibilityRole="progressbar" accessibilityLabel="Loading homes" style={sides}>
        {block({ width: 172, height: 40, marginTop: 6 }, c.raised)}
        <Text style={[textStyles.heading, styles.title, { color: c.ink }]}>Loading homes</Text>
        {block({ width: 208, height: 14, marginTop: 7 }, c.raised)}
        {block({ height: 56, marginTop: 25 })}
        {block({ height: 56, marginTop: 12 })}
        <View style={styles.links}>
          {block({ width: 30, height: 14, marginRight: 18 })}
          {block({ width: 34, height: 14, marginRight: 14 })}
          {block({ width: 63, height: 14 })}
          {block({ width: 92, height: 14 })}
        </View>
        <View style={styles.sectionTitle}>
          {block({ width: 172, height: 24 })}
          {block({ width: 50, height: 14 })}
        </View>
        {block({ aspectRatio: 372 / 300, marginTop: 12, borderRadius: radius.card })}
        {block({ width: 104, height: 24, marginTop: 21 })}
        {block({ width: 204, height: 18, marginTop: 13 })}
        {block({ width: 208, height: 14, marginTop: 11 })}
        {block({ height: 264, marginTop: 45, borderRadius: radius.card })}
      </View>
    </View>
  );
}

const row = { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' } as const;

const styles = StyleSheet.create({
  hero: { position: 'absolute', top: 0, left: 0, right: 0 },
  pill: { borderRadius: radius.pill, borderCurve: 'continuous' },
  title: { marginTop: 12 },
  links: { ...row, marginTop: 12 },
  sectionTitle: { ...row, marginTop: 44 },
});
