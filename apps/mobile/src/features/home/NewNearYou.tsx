import { router } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { PublicListing } from '@buybuild/contracts/types';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { pageEdge, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { HomeCard } from './HomeCard';

/** The next newest homes in a sideways row; the rest are behind See all. */
export function NewNearYou({ homes }: { homes: readonly PublicListing[] }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const sides = { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right };

  return (
    <View style={styles.section}>
      <View style={sides}>
        <SectionTitle title="New near you" action={{ onPress: () => router.push('/discover') }} />
      </View>
      {homes.length === 0 ? (
        <Text style={[textStyles.body, styles.none, sides, { color: c.ink }]}>No other homes here yet.</Text>
      ) : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.row}
          contentContainerStyle={[styles.cards, sides]}
        >
          {homes.map((listing) => (
            <HomeCard key={listing.listingCode} listing={listing} />
          ))}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { paddingTop: 36 },
  none: { marginTop: 8 },
  row: { marginTop: 8 },
  cards: { gap: 12 },
});
