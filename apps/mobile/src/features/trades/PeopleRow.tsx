import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { PublicProvider } from '@buybuild/contracts/types';
import { CutOut } from '@/features/ui/CutOut';
import { Photo } from '@/features/ui/Photo';
import { pageEdge, radius, scale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { tradeLabel } from './providerDisplay';
import { openBusiness, providerSpoken } from './ProviderRow';
import { tradeCrop, tradeCut, tradeIcon, tradeRowPhoto } from './tradePhotos';

const ROUND = 118 * scale;
/** The ring and the ground between it and the picture. */
const RING = 3;
const RING_GAP = 4;
/** The most a person's column widens for larger text, so that a name is not broken mid-word. */
const WIDEN_MAX = 2;

/** The nearest businesses as round pictures of their trade, to swipe along. */
export function PeopleRow({ providers }: { providers: readonly PublicProvider[] }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { fontScale } = useWindowDimensions();
  const width = ROUND * Math.min(Math.max(fontScale, 1), WIDEN_MAX);
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.scroll}
      contentContainerStyle={[
        styles.row,
        { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right },
      ]}
    >
      {providers.map((provider, index) => {
        const cut = tradeCut(provider.category);
        const photo = tradeRowPhoto(provider.category, index);
        return (
          <Pressable
            key={provider.listingCode}
            onPress={() => openBusiness(provider)}
            accessibilityRole="button"
            accessibilityLabel={providerSpoken(provider)}
            style={({ pressed }) => [{ width }, pressed && styles.pressed]}
          >
            <View style={[styles.ring, { borderColor: c.accent }]}>
              <View style={[styles.picture, { backgroundColor: c.tint }]}>
                {cut ? (
                  <CutOut name={cut} height={ROUND - 18} />
                ) : (
                  <Photo
                    source={photo}
                    crop={tradeCrop(photo)}
                    fallbackIcon={tradeIcon(provider.category)}
                    iconSize={40}
                    emptyColor={c.tint}
                  />
                )}
              </View>
            </View>
            <Text style={[textStyles.rowTitle, styles.name, { color: c.ink }]}>
              {provider.businessName}
            </Text>
            <Text style={[textStyles.note, styles.centre, { color: c.muted }]}>
              {tradeLabel(provider.category)}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  // Not stretched by a page that is taller than what is on it.
  scroll: { flexGrow: 0 },
  row: { gap: 14 },
  ring: {
    alignSelf: 'center',
    width: ROUND,
    height: ROUND,
    padding: RING_GAP,
    borderWidth: RING,
    borderRadius: radius.pill,
  },
  picture: {
    flex: 1,
    justifyContent: 'flex-end',
    borderRadius: radius.pill,
    overflow: 'hidden',
  },
  name: { marginTop: 8, textAlign: 'center' },
  centre: { textAlign: 'center' },
  pressed: { opacity: 0.75 },
});
