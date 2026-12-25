import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { ScreenState } from '@/features/ui/ScreenState';
import { SearchPill } from '@/features/ui/SearchPill';
import { isOffline } from '@/lib/network';
import { displayMaxScale, pageEdge, radius, scale, shadows, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { CutSteel } from './CutSteel';
import { openMaterialSearch } from './openMaterialSearch';

/** A sack's outline and its folded mouth, as drawn in a 100 by 130 box. */
const SACK = 'M4 4 Q50 9 96 4 Q88 24 90 62 Q90 102 97 127 L3 127 Q10 102 10 62 Q12 24 4 4 Z';
const FOLD = 'M8 15 Q50 20 92 15';
const SACKS = [0, 1, 2];

function useSides() {
  const insets = useSafeAreaInsets();
  return { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right };
}

/** The Materials home while it loads: still blocks where the bags, prices and rows will be. */
export function MaterialsLoading() {
  const c = useColors();
  const sides = useSides();
  const block = (width: number | `${number}%`, height: number, marginTop = 0, color: string = c.raised) => (
    <View style={[styles.block, { width, height, marginTop, backgroundColor: color }]} />
  );

  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel="Loading materials">
      <View style={[styles.loadingHero, sides, { backgroundColor: c.materials }]}>
        <Text style={[textStyles.pageTitle, { color: c.ink }]} maxFontSizeMultiplier={displayMaxScale}>Loading materials</Text>
        <View style={[styles.searchBlock, { backgroundColor: c.page }]} />
        <View style={styles.sacks}>
          {SACKS.map((sack) => (
            <Svg key={sack} width={104 * scale} height={135 * scale} viewBox="0 0 100 130">
              {/* The pale tint at most of its strength, which reads as the drawn light amber. */}
              <Path d={SACK} fill={c.materialsPale} opacity={0.65} />
            </Svg>
          ))}
        </View>
      </View>
      <View style={sides}>
        <View style={[styles.loadingCard, { backgroundColor: c.page }]}>
          <View style={styles.sacksRow}>
            {SACKS.map((column) => (
              <View key={column} style={styles.centred}>
                {block('80%', 18)}
                {block('64%', 12, 8)}
              </View>
            ))}
          </View>
          {block('100%', 52, 16)}
        </View>
        <View style={styles.loadingRows}>
          {block(220, 24)}
          <View style={styles.cards}>
            {SACKS.map((row) => (
              <View key={row} style={[styles.row, { backgroundColor: c.page, borderColor: c.line }]}>
                <View style={[styles.thumb, { backgroundColor: c.materialsPale }]} />
                <View style={styles.lines}>
                  {block('64%', 14, 6)}
                  {block('88%', 20, 12)}
                  {block('50%', 12, 12)}
                </View>
              </View>
            ))}
          </View>
        </View>
      </View>
    </View>
  );
}

/** Nothing listed at all: search over three empty places on a shelf. */
export function MaterialsEmpty() {
  const c = useColors();
  const sides = useSides();
  return (
    <View style={[styles.emptyHero, sides, { backgroundColor: c.materials }]}>
      <Text accessibilityRole="header" style={[textStyles.pageTitle, { color: c.ink }]} maxFontSizeMultiplier={displayMaxScale}>
        Nothing here yet
      </Text>
      <Text style={[textStyles.body, styles.emptyWords, { color: c.ink }]}>{'No materials are listed yet.\nPull down to check again.'}</Text>
      <View style={styles.emptySearch}>
        <SearchPill placeholder="Product, brand or code" onPress={() => openMaterialSearch('shop', { isTyping: true })} />
      </View>
      <View style={styles.shelf} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <View style={styles.outlines}>
          {SACKS.map((sack) => (
            <Svg key={sack} width={92 * scale} height={120 * scale} viewBox="0 0 100 130">
              <Path d={`${SACK} ${FOLD}`} fill="none" stroke={c.ink} strokeWidth={2.17} strokeDasharray="7.6 6.1" strokeLinecap="round" strokeLinejoin="round" />
            </Svg>
          ))}
        </View>
        <View style={[styles.plank, { backgroundColor: c.ink }]} />
      </View>
    </View>
  );
}

/** The home could not load: a white house on the section's amber, which runs under the tab bar. */
export function MaterialsProblem({ error, onRetry, bottom }: { error: Error; onRetry: () => void; bottom: number }) {
  const c = useColors();
  const isUnsent = isOffline(error);
  return (
    <View style={[styles.ground, { backgroundColor: c.materials, paddingBottom: bottom }]}>
      {/* The extra box keeps the house at the top: ScreenState centres itself in a column it can grow in. */}
      <View>
        <ScreenState
          kind={isUnsent ? 'offline' : 'error'}
          tone="materials"
          isOnColour
          title={isUnsent ? 'You seem to be offline' : 'Couldn’t load materials'}
          message={isUnsent ? 'Check your connection and try again.' : error.message}
          art={<SteelOnGround />}
          action={{ label: 'Try again', onPress: onRetry }}
        />
      </View>
    </View>
  );
}

function SteelOnGround() {
  const c = useColors();
  return (
    <View style={styles.art}>
      <CutSteel width={356 * scale} />
      <View style={[styles.line, { backgroundColor: c.ink }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  block: { maxWidth: '100%', borderRadius: radius.checkbox, borderCurve: 'continuous' },
  loadingHero: { paddingTop: 22, paddingBottom: 34 },
  searchBlock: { marginTop: 18, height: 56, borderRadius: radius.tile, borderCurve: 'continuous' },
  // The card laid over the foot of the block covers the sacks' feet, as drawn.
  sacks: { marginTop: 42, flexDirection: 'row', justifyContent: 'space-around' },
  loadingCard: { marginTop: -40, padding: 16, borderRadius: radius.card, borderCurve: 'continuous', boxShadow: shadows.card },
  sacksRow: { flexDirection: 'row' },
  centred: { flex: 1, alignItems: 'center' },
  loadingRows: { paddingTop: 36 },
  cards: { marginTop: 18, gap: 12 },
  row: { flexDirection: 'row', gap: 14, padding: 14, borderWidth: 1, borderRadius: radius.card, borderCurve: 'continuous' },
  thumb: { width: 96, height: 104, borderRadius: radius.control, borderCurve: 'continuous' },
  lines: { flex: 1 },
  emptyHero: { paddingTop: 22, paddingBottom: 34 },
  emptyWords: { marginTop: 8 },
  emptySearch: { marginTop: 18 },
  shelf: { marginTop: 44 },
  outlines: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', paddingHorizontal: 20 },
  plank: { height: 12, borderRadius: 4 },
  ground: { flexGrow: 1 },
  // Out to the walls of the panel, which pads its contents by 24, and down to 16 above the button.
  art: { alignSelf: 'stretch', marginTop: 25, marginHorizontal: -24, marginBottom: -16 },
  line: { height: 3 },
});
