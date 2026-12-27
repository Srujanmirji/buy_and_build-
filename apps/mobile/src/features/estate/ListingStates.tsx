import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RoundIconButton } from '@/features/ui/RoundIconButton';
import { useColors } from '@/lib/useColors';
import { pageEdge, radius, textStyles } from '@/lib/theme';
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
      <View
        style={[styles.photo, { marginTop: -bleed, height: photo - 40, backgroundColor: c.raised }]}
      />
      <View style={[styles.floating, { top: top + 8 }]}>
        <RoundIconButton icon="chevronLeft" label="Back" variant="onPage" onPress={goBack} />
      </View>
      <View
        style={styles.words}
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel="Loading this home"
      >
        <View style={[styles.price, raised]} />
        <View style={[styles.line, raised]} />
        <View style={styles.tiles}>
          {[0, 1, 2].map((tile) => (
            <View key={tile} style={[styles.tile, { backgroundColor: c.page }]} />
          ))}
        </View>
        <View style={[styles.card, { backgroundColor: c.page }]} />
        <Text style={[textStyles.caption, styles.note, { color: c.muted }]}>Loading this home</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  photo: { alignSelf: 'stretch' },
  floating: { position: 'absolute', left: 16 },
  words: { paddingHorizontal: pageEdge, paddingTop: 6 },
  price: { width: 172, height: 46, borderRadius: radius.control },
  line: { width: 208, height: 18, borderRadius: radius.control, marginTop: 12 },
  tiles: { flexDirection: 'row', gap: 8, marginTop: 18 },
  tile: { flex: 1, height: 74, borderRadius: radius.tile },
  card: { height: 132, borderRadius: radius.card, marginTop: 20 },
  note: { marginTop: 12, textAlign: 'center' },
});
