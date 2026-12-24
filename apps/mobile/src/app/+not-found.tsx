import { Stack, router } from 'expo-router';
import { ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path, Rect } from 'react-native-svg';
import { SectionTiles } from '@/features/home/SectionTiles';
import { Button } from '@/features/ui/Button';
import { Icon } from '@/features/ui/Icon';
import { RoundIconButton } from '@/features/ui/RoundIconButton';
import { StatusBarCover, useScrolled } from '@/features/ui/StatusBarCover';
import { minTouch, pageEdge, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

/** The drawing's width, header height and street height. */
const DRAWN = { width: 412, header: 420, street: 272 };

/** An old or mistyped link: the app's own page, instead of the router's developer one. */
export default function NotFound() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { isScrolled, scrolling } = useScrolled();
  const k = width / DRAWN.width;
  const top = insets.top + 4;
  const sides = { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right };

  return (
    <View style={styles.screen}>
      <ScrollView
        style={{ backgroundColor: c.page }}
        contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}
        keyboardShouldPersistTaps="handled"
        {...scrolling}
      >
        <Stack.Screen options={{ headerShown: false }} />
        <View
          style={{
            height: Math.max(DRAWN.header * k, top + minTouch + DRAWN.street * k),
            paddingTop: top,
            backgroundColor: c.propertiesPale,
          }}
        >
          <View style={[styles.back, sides]}>
            <RoundIconButton
              icon="chevronLeft"
              label="Back"
              onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
            />
          </View>
          <Street width={width} height={DRAWN.street * k} />
          <View
            style={[
              styles.glass,
              { left: 166 * k, bottom: 74 * k, width: 80 * k, height: 80 * k, borderRadius: 26 * k, backgroundColor: c.page },
            ]}
          >
            <Icon name="search" size={42 * k} color={c.ink} />
          </View>
        </View>

        <View style={[styles.words, sides]}>
          <Text accessibilityRole="header" style={[textStyles.pageTitle, { color: c.ink }]}>
            {'We can’t find\nthat page'}
          </Text>
          <Text style={[textStyles.body, styles.message, { color: c.ink }]}>The link may be old, or mistyped.</Text>
          <Button label="Go to Home" onPress={() => router.replace('/')} />
        </View>
        <View style={[styles.tiles, sides]}>
          <SectionTiles isPale />
        </View>
      </ScrollView>
      <StatusBarCover isShown={isScrolled} tone="properties" />
    </View>
  );
}

/** Two houses and the gap where the one asked for should be, standing on a navy line. */
function Street({ width, height }: { width: number; height: number }) {
  const c = useColors();
  return (
    <View style={styles.street} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width={width} height={height} viewBox={`0 0 ${DRAWN.width} ${DRAWN.street}`}>
        <House x={-22} />
        <Path
          d="M124 268V77Q124 68 134 62.4L197 27Q206 22 215 27L278 62.4Q288 68 288 77V268"
          fill="none"
          stroke={c.ink}
          strokeWidth={3}
          strokeDasharray="3 11"
          strokeLinecap="round"
        />
        <House x={300} />
        <Path d={`M0 270H${DRAWN.width}`} stroke={c.ink} strokeWidth={4} />
      </Svg>
    </View>
  );
}

/** A blue house 134 wide with two windows and a door, its left wall at `x`. */
function House({ x }: { x: number }) {
  const c = useColors();
  return (
    <>
      <Path
        d={`M${x} 268V125Q${x} 116 ${x + 10} 109.1L${x + 58} 76.2Q${x + 67} 70 ${x + 76} 76.2L${x + 124} 109.1Q${x + 134} 116 ${x + 134} 125V268Z`}
        fill={c.properties}
      />
      <Rect x={x + 31} y={136} width={26} height={30} rx={4} fill={c.page} />
      <Rect x={x + 77} y={136} width={26} height={30} rx={4} fill={c.page} />
      <Path d={`M${x + 52} 268v-50a6 6 0 0 1 6-6h18a6 6 0 0 1 6 6v50z`} fill={c.ink} />
    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  back: { flexDirection: 'row' },
  street: { position: 'absolute', left: 0, bottom: 0 },
  glass: { position: 'absolute', alignItems: 'center', justifyContent: 'center', borderCurve: 'continuous' },
  words: { paddingTop: 24 },
  message: { marginTop: 8, marginBottom: 18 },
  tiles: { paddingTop: 28 },
});
