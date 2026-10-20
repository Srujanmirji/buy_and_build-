import { Stack, router, useLocalSearchParams } from 'expo-router';
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useCart } from '@/features/cart/cartStore';
import { ASSET_BASE_URL } from '@/lib/config';
import { imageUri } from '@/lib/images';
import { useCatalogue } from '@/features/catalogue/useCatalogue';
import { formatINR } from '@buybuild/utils/formatters';

/** 1800 basis points is 18%. Whole percents, because every slab is one. */
function gstPercent(basisPoints: number): string {
  return `${basisPoints / 100}%`;
}

/**
 * One material's own page.
 *
 * It reads the same catalogue query the list does rather than its own
 * endpoint — one request, one cache, and no second copy of a price. The
 * website shipped the opposite: a hard-coded detail page beside a server-side
 * grid, so a repriced product showed one number on the shelf, another on its
 * own page, and a third at checkout.
 *
 */
export default function MaterialDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { add } = useCart();
  const { data, error, isPending } = useCatalogue();

  const sku = data?.find((row) => row.id === id);

  if (isPending) {
    return (
      <View style={styles.centre}>
        <Stack.Screen options={{ headerShown: true, title: '' }} />
        <ActivityIndicator />
      </View>
    );
  }

  // A missing product and an unreachable server are different answers, and
  // "not found" is a lie when nobody managed to look.
  if (error || !sku) {
    return (
      <View style={styles.centre}>
        <Stack.Screen options={{ headerShown: true, title: '' }} />
        <Text style={styles.errorText}>
          {error ? error.message : 'This product is no longer in the catalogue.'}
        </Text>
      </View>
    );
  }

  const uri = imageUri(sku.imageUrl, ASSET_BASE_URL);

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <Stack.Screen options={{ headerShown: true, title: sku.brand }} />

      {uri ? <Image source={{ uri }} style={styles.image} resizeMode="cover" /> : null}

      <Text style={styles.category}>{sku.categoryName}</Text>
      <Text style={styles.name}>{sku.name}</Text>
      <Text style={styles.brand}>{sku.brandName}</Text>

      <View style={styles.priceRow}>
        {/* Nobody sells this here, so there is no price to quote — only an ask. */}
        <Text style={styles.price}>
          {sku.pricePaise === null ? 'Price on request' : formatINR(sku.pricePaise)}
        </Text>
        {sku.pricePaise !== null && <Text style={styles.unit}>per {sku.unit}</Text>}
        {sku.pricePaise !== null && sku.mrpPaise != null && sku.mrpPaise > sku.pricePaise && (
          <Text style={styles.mrp}>{formatINR(sku.mrpPaise)}</Text>
        )}
      </View>

      {/*
        The server adds GST per line on top of this price. Saying so here is
        the difference between a shelf price and a surprise at checkout.
      */}
      <Text style={styles.muted}>Plus {gstPercent(sku.gstRateBp)} GST, added at checkout.</Text>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Specification</Text>
        <Text style={styles.cardBody}>{sku.specification}</Text>
      </View>

      <View style={styles.card}>
        <Detail label="Availability" value={sku.inStock ? 'In stock' : 'Out of stock'} />
        {sku.deliveryTime ? <Detail label="Delivery" value={sku.deliveryTime} /> : null}
        {/* The unit is written as the catalogue writes it. Adding an s turns
            kg into kgs and sq.ft into sq.fts. */}
        <Detail label="Minimum order" value={`${sku.minOrderQty} ${sku.unit}`} />
        <Detail label="SKU" value={sku.skuCode} />
        {/* Null until somebody has rated it — never shown as zero stars. */}
        {sku.averageRating != null ? (
          <Detail
            label="Rating"
            value={`${sku.averageRating.toFixed(1)}★ from ${sku.ratingCount} ${
              sku.ratingCount === 1 ? 'review' : 'reviews'
            }`}
          />
        ) : null}
        {sku.isQrVerified ? <Detail label="Verified" value="QR-verified batch" /> : null}
      </View>

      {/*
        Adding starts at the minimum order quantity, not at one: the server
        refuses anything below it, and a quantity the customer would only be
        told off for at checkout is not a quantity to offer.
      */}
      <Pressable
        style={[styles.button, !sku.inStock && styles.buttonDisabled]}
        onPress={() => {
          add(sku);
          router.push('/cart');
        }}
        disabled={!sku.inStock}
        accessibilityRole="button"
      >
        <Text style={styles.buttonText}>
          {sku.inStock
            ? `Add ${sku.minOrderQty} ${sku.unit} to cart`
            : 'Out of stock'}
        </Text>
      </Pressable>
    </ScrollView>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.detailRow}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={styles.detailValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, paddingBottom: 40, gap: 6, backgroundColor: '#f8fafc' },
  centre: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  image: { width: '100%', height: 220, borderRadius: 14, backgroundColor: '#f1f5f9', marginBottom: 10 },
  category: { fontSize: 11, fontWeight: '700', color: '#64748b', textTransform: 'uppercase' },
  name: { fontSize: 24, fontWeight: '800', color: '#0f172a' },
  brand: { fontSize: 13, color: '#64748b' },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', gap: 8, marginTop: 10 },
  price: { fontSize: 26, fontWeight: '800', color: '#0f172a' },
  unit: { fontSize: 12, color: '#64748b' },
  mrp: { fontSize: 12, color: '#94a3b8', textDecorationLine: 'line-through' },
  muted: { fontSize: 12, color: '#64748b' },
  card: {
    backgroundColor: '#fff',
    borderColor: '#e2e8f0',
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    gap: 8,
    marginTop: 14,
  },
  cardTitle: { fontSize: 11, fontWeight: '800', color: '#64748b', textTransform: 'uppercase' },
  cardBody: { fontSize: 13, color: '#334155', lineHeight: 19 },
  detailRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  detailLabel: { fontSize: 13, color: '#64748b' },
  detailValue: { fontSize: 13, fontWeight: '700', color: '#0f172a', flexShrink: 1, textAlign: 'right' },
  button: {
    backgroundColor: '#0f172a',
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 20,
  },
  buttonDisabled: { backgroundColor: '#94a3b8' },
  buttonText: { color: '#fff', fontWeight: '800', fontSize: 14 },
  errorText: { color: '#9f1239', fontWeight: '700', fontSize: 13, textAlign: 'center' },
});
