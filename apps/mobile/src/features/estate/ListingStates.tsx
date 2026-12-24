import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/features/ui/Button';
import { CutOut } from '@/features/ui/CutOut';
import { HousePanel } from '@/features/ui/HousePanel';
import { RoundIconButton } from '@/features/ui/RoundIconButton';
import { useColors } from '@/lib/useColors';
import { pageEdge, radius, textStyles } from '@/lib/theme';
import { PausedDoor } from './detail/PausedDoor';
import { goBack } from './DetailHero';

/** iPhone already insets a scroll view below the status bar; Android does not. */
function useStatusBarGap() {
  const insets = useSafeAreaInsets();
  return process.env.EXPO_OS === 'ios' ? 0 : insets.top;
}

/** Grey blocks where the photo, price, figures and card will be. */
export function ListingLoading() {
  const c = useColors();
  const top = useStatusBarGap();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const photo = (width * 452) / 412;
  const raised = { backgroundColor: c.raised };
  // The grey photo runs up under the status bar, as the real one does.
  const bleed = process.env.EXPO_OS === 'ios' ? insets.top : 0;

  return (
    <View>
      <View style={[styles.photo, { marginTop: -bleed, height: photo - 40, backgroundColor: c.surface }]} />
      <View style={[styles.floating, { top: top + 8 }]}>
        <RoundIconButton icon="chevronLeft" label="Back" variant="onPage" onPress={goBack} />
      </View>
      <View style={styles.words} accessible accessibilityRole="progressbar" accessibilityLabel="Loading this home">
        <View style={[styles.price, raised]} />
        <View style={[styles.line, raised]} />
        <View style={styles.tiles}>
          {[0, 1, 2].map((tile) => (
            <View key={tile} style={[styles.tile, { backgroundColor: c.surface }]} />
          ))}
        </View>
        <View style={[styles.card, { backgroundColor: c.surface }]} />
        <Text style={[textStyles.caption, styles.note, { color: c.muted }]}>Loading this home</Text>
      </View>
    </View>
  );
}

/**
 * A home that left the market, or whose poster paused it. The link was good
 * once, so it says where to go next: a shut door for paused, the drawn house
 * for gone.
 */
export function ListingGone({
  kind,
  title,
  message,
  onSearch,
}: {
  kind: 'paused' | 'gone';
  title: string;
  message: string;
  onSearch: () => void;
}) {
  const top = useStatusBarGap();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  // The drawing's 412 wide frame has a 372 wide house.
  const inner = width - pageEdge * 2 - insets.left - insets.right;
  const k = inner / 372;
  const sides = { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right };
  const isPaused = kind === 'paused';

  return (
    <View style={[sides, { paddingTop: top }]}>
      <View style={styles.back}>
        <RoundIconButton icon="chevronLeft" label="Back" variant="onPage" onPress={goBack} />
      </View>
      <View style={{ paddingTop: isPaused ? 16 : 28 }}>
        <HousePanel
          tone="properties"
          icon={isPaused ? undefined : 'home'}
          title={title}
          message={message}
          art={
            isPaused ? (
              <View style={styles.door}>
                <PausedDoor width={inner} />
              </View>
            ) : (
              <View style={[styles.villa, { width: inner, height: 262 * k }]}>
                <CutOut name="villaCut" height={190 * k} />
                <Ground />
              </View>
            )
          }
        >
          <Button label="Search homes" onPress={onSearch} />
        </HousePanel>
      </View>
    </View>
  );
}

function Ground() {
  const c = useColors();
  return <View style={[styles.ground, { backgroundColor: c.ink }]} />;
}

const styles = StyleSheet.create({
  photo: { alignSelf: 'stretch' },
  floating: { position: 'absolute', left: 16 },
  words: { paddingHorizontal: pageEdge, paddingTop: 6 },
  price: { width: 172, height: 46, borderRadius: radius.segment },
  line: { width: 208, height: 18, borderRadius: radius.segment, marginTop: 12 },
  tiles: { flexDirection: 'row', gap: 8, marginTop: 18 },
  tile: { flex: 1, height: 74, borderRadius: radius.tile },
  card: { height: 132, borderRadius: radius.card, marginTop: 20 },
  note: { marginTop: 12, textAlign: 'center' },
  back: { flexDirection: 'row' },
  // The art reaches the house's walls, past its side padding, and stands just above the button.
  door: { marginBottom: -14 },
  villa: { justifyContent: 'flex-end', marginBottom: -16 },
  ground: { alignSelf: 'stretch', height: 3 },
});
