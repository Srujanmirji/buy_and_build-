import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { PublicListing } from '@buybuild/contracts/types';
import { formatINR, formatPropertyPrice } from '@buybuild/utils/formatters';
import {
  EMI_ASSUMED_ANNUAL_RATE_PERCENT,
  EMI_ASSUMED_YEARS,
  estimateEmi,
} from '@buybuild/utils/loan';
import { pageTitle } from '@/features/estate/detail/detailModel';
import { Icon } from '@/features/ui/Icon';
import { minTouch, radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

/**
 * The monthly loan estimate on a home for sale, and the way into the
 * calculator. It shows for what the website estimates (`estimateEmi`), with
 * every assumption beside the figure, so it cannot be read as an offer.
 */
export function EmiCard({
  listing,
  isUnderFacts,
}: {
  listing: PublicListing;
  isUnderFacts: boolean;
}) {
  const c = useColors();
  const isForSale = listing.purpose === 'sale' && listing.isAvailable;
  const estimate = isForSale ? estimateEmi(listing.salePricePaise, listing.propertyType) : null;
  if (!estimate || !listing.salePricePaise) return null;

  const price = listing.salePricePaise;
  const emi = formatINR(estimate.emiPaise);
  const terms = `a month for ${EMI_ASSUMED_YEARS} years at ${EMI_ASSUMED_ANNUAL_RATE_PERCENT}%, on a loan of ${Math.round(estimate.loanToValue * 100)}% of the price`;
  const open = () =>
    router.push({
      pathname: '/properties/loan',
      params: {
        price: String(price),
        home: `${pageTitle(listing)}, ${formatPropertyPrice(price)}`,
      },
    });

  return (
    <Pressable
      onPress={open}
      accessibilityRole="button"
      accessibilityLabel={`Estimated home loan EMI, ${emi} ${terms}`}
      accessibilityHint="Opens the loan calculator"
      style={({ pressed }) => [
        styles.card,
        isUnderFacts ? styles.under : styles.alone,
        { backgroundColor: c.properties },
        pressed && styles.pressed,
      ]}
    >
      <Text style={[textStyles.labelSmall, { color: c.ink }]}>Estimated home loan EMI</Text>
      <Text style={[textStyles.title, { color: c.ink }]}>{emi}</Text>
      <View style={styles.foot}>
        <Text style={[textStyles.note, styles.terms, { color: c.ink }]}>{terms}</Text>
        <View style={[styles.plate, { backgroundColor: c.page }]}>
          <Icon name="calculator" size={24} color={c.ink} />
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { padding: 18, gap: 4, borderRadius: radius.card, borderCurve: 'continuous' },
  under: { marginTop: 12 },
  alone: { marginTop: 36 },
  foot: { flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  terms: { flex: 1 },
  plate: {
    width: minTouch,
    height: minTouch,
    borderRadius: radius.control,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.75 },
});
