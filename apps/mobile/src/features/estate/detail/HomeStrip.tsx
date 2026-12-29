import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { PublicListing } from '@buybuild/contracts/types';
import { Photo } from '@/features/ui/Photo';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { API_BASE_URL } from '@/lib/config';
import { imageUri, smallCopy } from '@/lib/images';
import { radius, scale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { homeName } from '../listingCard';
import { priceParts } from '../listingDisplay';
import { SaveHeart } from '../SaveHeart';

const CARD = { width: 190 * scale, photo: 122 * scale };

/** A row of other homes to swipe through: photo, price and name. `bleed` is the page's side padding, so the row runs off the screen. */
export function HomeStrip({
  title,
  items,
  bleed,
  onSeeAll,
}: {
  title: string;
  items: readonly PublicListing[];
  bleed: { left: number; right: number };
  onSeeAll: () => void;
}) {
  if (items.length === 0) return null;
  return (
    <View style={styles.section}>
      <SectionTitle title={title} action={{ onPress: onSeeAll }} />
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ marginLeft: -bleed.left, marginRight: -bleed.right }}
        contentContainerStyle={[styles.row, { paddingLeft: bleed.left, paddingRight: bleed.right }]}
      >
        {items.map((item) => (
          <StripCard key={item.listingCode} item={item} />
        ))}
      </ScrollView>
    </View>
  );
}

function StripCard({ item }: { item: PublicListing }) {
  const c = useColors();
  const { amount } = priceParts(item);
  const per = item.purpose === 'rent' && item.monthlyRentPaise != null ? 'a month' : '';
  const name = homeName(item);
  const place = item.localityPublic.trim() || item.city;
  return (
    <View style={styles.card}>
      <Pressable
        onPress={() => router.push(`/properties/${item.listingCode}`)}
        accessibilityRole="button"
        accessibilityLabel={[`${amount} ${per}`.trim(), name, place].join(', ')}
        style={({ pressed }) => pressed && styles.pressed}
      >
        <View style={styles.photo}>
          <Photo source={smallCopy(imageUri(item.coverImageUrl, API_BASE_URL))} emptyLabel="No photo yet" emptyColor={c.tint} iconSize={28} />
        </View>
        <Text style={[textStyles.price, styles.price, { color: c.ink }]}>
          {amount}
          {per ? <Text style={[textStyles.note, { color: c.muted }]}> {per}</Text> : null}
        </Text>
        <Text style={[textStyles.rowTitle, { color: c.ink }]}>{name}</Text>
        <Text style={[textStyles.note, { color: c.muted }]}>{place}</Text>
      </Pressable>
      <View style={styles.heart}>
        <SaveHeart listing={item} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: 20, gap: 8 },
  row: { gap: 10 },
  card: { width: CARD.width },
  photo: { height: CARD.photo, borderRadius: radius.control, borderCurve: 'continuous', overflow: 'hidden' },
  price: { marginTop: 8 },
  heart: { position: 'absolute', top: 6, right: 6 },
  pressed: { opacity: 0.75 },
});
