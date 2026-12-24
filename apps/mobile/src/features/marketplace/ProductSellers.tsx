import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import type { PriceRange } from '@buybuild/contracts/types';
import { formatINR } from '@buybuild/utils/formatters';
import { useLocation } from '@/features/location/locationStore';
import { colors, fonts, radius } from '@/lib/theme';
import { rangeLabel } from './enquiry';
import {
  SELLER_SORTS,
  dispatchText,
  pickedSeller,
  sortSellers,
  stockText,
  withGstPaise,
  type SellerSort,
} from './sellerOffers';
import { useSellersStocking } from './useMarketplace';

interface ProductSellersProps {
  skuCode: string;
  unit: string;
  gstRateBp: number;
  hsnCode: string | null;
  /** The product's range, shown if the sellers' own prices cannot be loaded. */
  range: PriceRange | null;
  /** With a seller: an enquiry to them alone. With null: to every seller who has it. */
  onEnquire: (sellerId: string | null) => void;
}

/**
 * Every seller near the buyer with their own price (with GST), stock and
 * dispatch time, as on the website. One is picked, the cheapest who has it
 * until the buyer taps another, and the price and tiles at the top are theirs.
 * Each seller has their own Enquire; the big button asks all of them. No phone
 * numbers here: those come through an enquiry.
 */
export function ProductSellers({ skuCode, unit, gstRateBp, hsnCode, range, onEnquire }: ProductSellersProps) {
  const { pincode } = useLocation();
  const { data, error, isPending, refetch } = useSellersStocking(skuCode, pincode);
  const [sort, setSort] = useState<SellerSort>('price_asc');
  const [pickedId, setPickedId] = useState<string | null>(null);

  if (pincode === null) {
    return (
      <View style={styles.card}>
        <Text style={styles.muted}>Set your pincode to see the sellers near you and their prices.</Text>
      </View>
    );
  }

  if (isPending) {
    return (
      <View style={styles.card} accessibilityLabel="Loading sellers">
        <ActivityIndicator color={colors.muted} />
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.card} accessibilityRole="alert">
        {range ? <Text style={styles.price}>{rangeLabel(range, unit)}</Text> : null}
        <Text style={styles.errorText}>Prices could not be loaded.</Text>
        <Pressable onPress={() => void refetch()} accessibilityRole="button" style={styles.retry}>
          <Text style={styles.link}>Try again</Text>
        </Pressable>
      </View>
    );
  }

  const sellers = data?.items ?? [];
  if (sellers.length === 0) {
    return (
      <View style={styles.card}>
        <Text style={styles.price}>No seller near {pincode} yet</Text>
        <Text style={styles.muted}>Nobody who serves your pincode sells this yet.</Text>
      </View>
    );
  }

  const picked = pickedSeller(sellers, pickedId);
  const sorted = sortSellers(sellers, sort);

  return (
    <>
      <View style={styles.card}>
        {picked?.pricePaise != null ? (
          <>
            <Text style={styles.price}>
              {formatINR(withGstPaise(picked.pricePaise, gstRateBp))}
              <Text style={styles.unit}> / {unit} incl. GST</Text>
            </Text>
            <Text style={styles.muted}>
              From <Text style={styles.strong}>{picked.businessName}</Text>
              {sellers.length > 1 ? ` · ${sellers.length} sellers serve ${pincode}` : ` · serves ${pincode}`}
            </Text>
          </>
        ) : range ? (
          <Text style={styles.price}>{rangeLabel(range, unit)}</Text>
        ) : null}

        {picked ? (
          <View style={styles.tiles}>
            <View style={styles.tile}>
              <Text style={styles.tileLabel}>Stock</Text>
              <Text style={[styles.tileValue, !picked.inStock && styles.errorText]}>
                {picked.inStock ? (picked.stockQty ? `${picked.stockQty.toLocaleString('en-IN')} ${unit}` : 'In stock') : 'Out of stock'}
              </Text>
            </View>
            <View style={styles.tile}>
              <Text style={styles.tileLabel}>Dispatch</Text>
              <Text style={styles.tileValue}>
                {picked.dispatchDays == null
                  ? 'Ask the seller'
                  : picked.dispatchDays === 0
                    ? 'Same day'
                    : `${picked.dispatchDays} ${picked.dispatchDays === 1 ? 'Day' : 'Days'}`}
              </Text>
            </View>
          </View>
        ) : null}

        <Text style={styles.taxStrip}>
          {hsnCode ? `HSN ${hsnCode} · ` : ''}GST {gstRateBp / 100}%
        </Text>

        <Pressable
          style={styles.button}
          onPress={() => onEnquire(null)}
          accessibilityRole="button"
        >
          <Text style={styles.buttonText}>{sellers.length > 1 ? 'Enquire with all sellers' : 'Enquire now'}</Text>
        </Pressable>
        <Text style={styles.muted}>
          {sellers.length > 1 ? 'Or enquire with one seller below. ' : ''}They get your name and number and call you back.
        </Text>
      </View>

      <Text style={styles.sectionTitle}>Available sellers ({sellers.length})</Text>
      {sellers.length > 1 ? (
        <View style={styles.sorts} accessibilityRole="radiogroup" accessibilityLabel="Sort sellers">
          {SELLER_SORTS.map((option) => (
            <Pressable
              key={option.value}
              onPress={() => setSort(option.value)}
              accessibilityRole="radio"
              accessibilityState={{ checked: sort === option.value }}
              style={[styles.sortChip, sort === option.value && styles.sortChipOn]}
            >
              <Text style={[styles.sortText, sort === option.value && styles.sortTextOn]}>{option.label}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}

      {sorted.map((seller) => {
        const isPicked = seller.id === picked?.id;
        const dispatch = dispatchText(seller.dispatchDays);
        return (
          <View key={seller.id} style={[styles.card, isPicked && styles.cardPicked]}>
            <Pressable
              onPress={() => setPickedId(seller.id)}
              accessibilityRole="radio"
              accessibilityState={{ checked: isPicked }}
              accessibilityLabel={`${seller.businessName}, compare their price and stock`}
              style={styles.sellerTop}
            >
              <View style={[styles.radio, isPicked && styles.radioOn]} />
              <View style={styles.sellerBody}>
                <Text style={styles.seller}>{seller.businessName}</Text>
                <Text style={styles.muted}>
                  {stockText(seller, unit)}
                  {dispatch ? ` · ${dispatch}` : ''}
                </Text>
              </View>
              {seller.pricePaise != null ? (
                <Text style={styles.sellerPrice}>
                  {formatINR(withGstPaise(seller.pricePaise, gstRateBp))}
                  {'\n'}
                  <Text style={styles.unit}>/ {unit} incl. GST</Text>
                </Text>
              ) : null}
            </Pressable>
            <View style={styles.sellerActions}>
              <Pressable onPress={() => router.push(`/shop/${seller.id}`)} accessibilityRole="link">
                <Text style={styles.link}>See shop ›</Text>
              </Pressable>
              <Pressable
                onPress={() => onEnquire(seller.id)}
                accessibilityRole="button"
                accessibilityLabel={`Enquire with ${seller.businessName}`}
                style={styles.sellerEnquire}
              >
                <Text style={styles.sellerEnquireText}>Enquire</Text>
              </Pressable>
            </View>
          </View>
        );
      })}
    </>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.card,
    padding: 14,
    gap: 8,
    marginTop: 10,
  },
  cardPicked: { borderColor: colors.ink },
  price: { fontSize: 24, fontFamily: fonts.heading, color: colors.ink },
  unit: { fontSize: 12, fontFamily: fonts.regular, color: colors.muted },
  muted: { fontSize: 12, fontFamily: fonts.regular, color: colors.muted },
  strong: { fontFamily: fonts.bold, color: colors.ink },
  errorText: { color: colors.error, fontFamily: fonts.bold, fontSize: 13 },
  retry: { minHeight: 44, justifyContent: 'center' },
  link: { fontSize: 13, fontFamily: fonts.bold, color: colors.actionText },
  tiles: { flexDirection: 'row', gap: 8 },
  tile: { flex: 1, borderWidth: 1, borderColor: colors.border, borderRadius: radius.control, padding: 10, gap: 2 },
  tileLabel: { fontSize: 10, fontFamily: fonts.bold, color: colors.muted, textTransform: 'uppercase' },
  tileValue: { fontSize: 14, fontFamily: fonts.bold, color: colors.ink },
  taxStrip: {
    fontSize: 12,
    fontFamily: fonts.regular,
    color: colors.body,
    backgroundColor: colors.page,
    borderRadius: radius.control,
    paddingHorizontal: 10,
    paddingVertical: 6,
    overflow: 'hidden',
  },
  button: {
    backgroundColor: colors.action,
    borderRadius: radius.control,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  buttonText: { color: colors.onAction, fontFamily: fonts.bold, fontSize: 14 },
  sectionTitle: {
    fontSize: 11,
    fontFamily: fonts.bold,
    color: colors.muted,
    textTransform: 'uppercase',
    marginTop: 20,
  },
  sorts: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  sortChip: {
    minHeight: 36,
    paddingHorizontal: 12,
    justifyContent: 'center',
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.border,
  },
  sortChipOn: { backgroundColor: colors.ink, borderColor: colors.ink },
  sortText: { fontSize: 12, fontFamily: fonts.bold, color: colors.ink },
  sortTextOn: { color: colors.onInk },
  sellerTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  radio: { width: 18, height: 18, borderRadius: 9, borderWidth: 2, borderColor: colors.muted, marginTop: 2 },
  radioOn: { borderColor: colors.ink, backgroundColor: colors.ink },
  sellerBody: { flex: 1, gap: 2 },
  seller: { fontSize: 15, fontFamily: fonts.bold, color: colors.ink },
  sellerPrice: { fontSize: 16, fontFamily: fonts.heading, color: colors.ink, textAlign: 'right' },
  sellerActions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 28 },
  sellerEnquire: {
    minHeight: 40,
    paddingHorizontal: 14,
    justifyContent: 'center',
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.muted,
  },
  sellerEnquireText: { fontSize: 13, fontFamily: fonts.bold, color: colors.actionText },
});
