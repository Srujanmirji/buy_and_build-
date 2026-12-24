import type { ReactNode } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { pageEdge, radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

interface HeroLoadingProps {
  /** The one line of real words: "Loading materials". */
  label: string;
  /** The same as the `PhotoHero` it stands in for. */
  ratio: number;
  /** What sits over the photo. Left out below a `SectionHeader`: the block then starts under it, not behind the status bar. */
  top?: ReactNode;
}

/** How far the hero's words start above the photo's end, and the grey block's end above that. */
const TEXT_RISE = 144;
const GREY_GAP = 20;

/** A page that opens with a photo, while it loads: still blocks where the words and buttons will be. */
export function HeroLoading({ label, ratio, top }: HeroLoadingProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  // The same pull up as `PhotoHero`, or the page would jump when it arrives.
  const isPulledUp = top !== undefined && process.env.EXPO_OS === 'ios';
  const textTop = Math.round(width * ratio) - TEXT_RISE;
  const grey = { backgroundColor: c.surface };
  const sides = { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right };

  return (
    <View style={{ marginTop: isPulledUp ? -insets.top : 0 }}>
      <View style={[styles.photo, grey, { height: textTop - GREY_GAP }]} />
      <View style={[sides, { minHeight: textTop, paddingTop: top === undefined ? 0 : insets.top + 8 }]}>{top}</View>
      <View style={sides} accessible accessibilityRole="progressbar" accessibilityLabel={label}>
        <View style={[styles.price, { backgroundColor: c.raised }]} />
        <Text style={[textStyles.heading, styles.label, { color: c.ink }]}>{label}</Text>
        <View style={[styles.detail, { backgroundColor: c.raised }]} />
        <View style={[styles.button, grey]} />
        <View style={[styles.pill, grey]} />
        <View style={[styles.title, grey]} />
        <View style={styles.tiles}>
          <View style={[styles.tile, grey]} />
          <View style={[styles.tile, grey]} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  photo: { position: 'absolute', top: 0, left: 0, right: 0 },
  price: { width: 172, height: 40, borderRadius: radius.pill, marginVertical: 6 },
  label: { marginTop: 6 },
  detail: { width: 208, height: 14, borderRadius: radius.pill, marginTop: 7, marginBottom: 5 },
  button: { height: 56, borderRadius: radius.pill, marginTop: 20 },
  pill: { height: 56, borderRadius: radius.pill, marginTop: 12 },
  title: { width: 172, height: 24, borderRadius: radius.pill, marginTop: 60 },
  tiles: { flexDirection: 'row', gap: 12, marginTop: 24 },
  tile: { flex: 1, aspectRatio: 180 / 216, borderRadius: radius.card, borderCurve: 'continuous' },
});
