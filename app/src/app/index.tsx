import { useMemo, useState } from 'react';
import { router } from 'expo-router';
import {
  ActivityIndicator,
  Image,
  Pressable,
  SectionList,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import type { Sku } from '@buybuild/contracts/types';
import { useCart } from '@/features/cart/cartStore';
import { useCatalogue } from '@/features/catalogue/useCatalogue';
import { useLocation } from '@/features/location/locationStore';
import { ASSET_BASE_URL } from '@/lib/config';
import { imageUri } from '@/lib/images';
import { formatPaise } from '@/lib/money';
import { useSession } from '@/lib/sessionContext';

/**
 * Who is signed in, and the way in or out.
 *
 * Here because sign-in existed but nothing on any screen reached it or
 * reflected it, so there was no way to see whether a session survived a
 * restart. Replaced by the real account tab in task 4.1.
 */
function SessionBar() {
  const { user, isRestoring } = useSession();

  if (isRestoring) return <Text style={styles.muted}>Checking your session…</Text>;

  return (
    <View style={styles.sessionRow}>
      <Text style={styles.sessionText}>
        {user ? `Signed in as ${user.fullName ?? user.phone}` : 'Not signed in'}
      </Text>
      <View style={styles.sessionActions}>
        {/* Browsing properties needs no account, so this is always here. */}
        <Pressable onPress={() => router.push('/properties')} accessibilityRole="button">
          <Text style={styles.sessionAction}>Properties</Text>
        </Pressable>
        <Pressable onPress={() => router.push('/services')} accessibilityRole="button">
          <Text style={styles.sessionAction}>Services</Text>
        </Pressable>
        {/* Orders and posting need an account, so they appear once there is one. */}
        {user && (
          <Pressable onPress={() => router.push('/orders')} accessibilityRole="button">
            <Text style={styles.sessionAction}>Orders</Text>
          </Pressable>
        )}
        {user && (
          <Pressable onPress={() => router.push('/sell')} accessibilityRole="button">
            <Text style={styles.sessionAction}>List something</Text>
          </Pressable>
        )}
        {/* Signing out moved into Account; the header has room for one
            account link, not two. */}
        <Pressable
          onPress={() => router.push(user ? '/account' : '/auth')}
          accessibilityRole="button"
        >
          <Text style={styles.sessionAction}>{user ? 'Account' : 'Sign in'}</Text>
        </Pressable>
      </View>
    </View>
  );
}

/**
 * One material, as the catalogue holds it.
 *
 * The price shown is the row checkout bills from, not a copy — so the shelf
 * cannot disagree with the invoice.
 */
function SkuRow({ sku }: { sku: Sku }) {
  const uri = imageUri(sku.imageUrl, ASSET_BASE_URL);

  return (
    <Pressable
      style={({ pressed }) => [
        styles.row,
        (!sku.inStock || sku.offerId === null) && styles.rowOut,
        pressed && styles.rowPressed,
      ]}
      onPress={() => router.push(`/material/${sku.id}`)}
      accessibilityRole="button"
    >
      {uri ? (
        <Image source={{ uri }} style={styles.thumb} resizeMode="cover" />
      ) : (
        <View style={[styles.thumb, styles.thumbEmpty]} />
      )}

      <View style={styles.rowBody}>
        <Text style={styles.brand}>{sku.brandName}</Text>
        <Text style={styles.name}>{sku.name}</Text>
        <Text style={styles.spec} numberOfLines={2}>
          {sku.specification}
        </Text>

        <View style={styles.priceRow}>
          {/* No offer means nobody sells it to this pincode. There is no price
              to show and inventing one would be a promise nobody can keep. */}
          <Text style={styles.price}>
            {sku.pricePaise === null ? 'Price on request' : formatPaise(sku.pricePaise)}
          </Text>
          {sku.pricePaise !== null && <Text style={styles.unit}>per {sku.unit} + GST</Text>}
          {/* Only a genuine saving. An MRP at or below the price is not one. */}
          {sku.pricePaise !== null && sku.mrpPaise != null && sku.mrpPaise > sku.pricePaise && (
            <Text style={styles.mrp}>{formatPaise(sku.mrpPaise)}</Text>
          )}
        </View>

        <Text style={styles.muted}>
          {sku.offerId === null
            ? 'No seller here yet — ask us for a quote'
            : sku.inStock
              ? sku.deliveryTime ?? 'In stock'
              : 'Out of stock'}
          {(sku.minOrderQty ?? 1) > 1 ? ` · minimum ${sku.minOrderQty} ${sku.unit}` : ''}
          {/* A rating is null until somebody has left one; never zero stars. */}
          {sku.averageRating != null ? ` · ${sku.averageRating.toFixed(1)}★ (${sku.ratingCount})` : ''}
        </Text>
      </View>
    </Pressable>
  );
}

/**
 * Which pincode this shelf is for.
 *
 * Not decoration: sellers register the areas they deliver to, so the answer
 * here decides what can be bought at all. Shown rather than hidden in a
 * setting, because a buyer looking at a short list deserves to see why.
 */
function DeliverTo() {
  const { pincode, isFromAccount, setPincode } = useLocation();
  const [draft, setDraft] = useState(pincode ?? '');

  const isReady = /^[1-9][0-9]{5}$/.test(draft);

  return (
    <View style={styles.deliverTo}>
      <View style={styles.deliverRow}>
        <Text style={styles.label}>Delivering to</Text>
        <TextInput
          style={styles.pincodeInput}
          value={draft}
          onChangeText={(text) => setDraft(text.replace(/\D/g, '').slice(0, 6))}
          onBlur={() => isReady && setPincode(draft)}
          placeholder="580020"
          keyboardType="number-pad"
          maxLength={6}
          accessibilityLabel="Delivery pincode"
        />
        <Pressable
          onPress={() => setPincode(isReady ? draft : null)}
          disabled={!isReady && pincode === null}
          accessibilityRole="button"
        >
          <Text style={styles.sessionAction}>{isReady ? 'Show' : 'Clear'}</Text>
        </Pressable>
      </View>

      <Text style={styles.muted}>
        {pincode === null
          ? 'Without a pincode you only see what we stock ourselves.'
          : isFromAccount
            ? 'From your account. Change it here to order somewhere else.'
            : `Sellers who deliver to ${pincode}.`}
      </Text>
    </View>
  );
}

/**
 * The materials catalogue.
 *
 * Grouped by category rather than filtered by it: with a catalogue this size,
 * headings show everything at once and chips would hide most of it behind a
 * tap. Search and filters when there is enough here to need them — and by
 * then they belong on the server.
 */
export default function Materials() {
  const { count } = useCart();
  const { data, error, isPending, refetch, isRefetching } = useCatalogue();

  const sections = useMemo(() => {
    if (!data) return [];

    // Keyed by slug, titled by the name the server sent — so a category the
    // admin adds tomorrow gets a heading without this app being rebuilt.
    const byCategory = new Map<string, { title: string; skus: Sku[] }>();
    for (const sku of data) {
      const group = byCategory.get(sku.category) ?? { title: sku.categoryName, skus: [] };
      byCategory.set(sku.category, { ...group, skus: [...group.skus, sku] });
    }

    // In stock first: an out-of-stock row at the top of a section reads as if
    // the whole category is unavailable.
    return [...byCategory.values()].map((group) => ({
      title: group.title,
      data: [...group.skus].sort((a, b) => Number(b.inStock) - Number(a.inStock)),
    }));
  }, [data]);

  return (
    <SectionList
      sections={sections}
      keyExtractor={(sku) => sku.id}
      contentContainerStyle={styles.page}
      stickySectionHeadersEnabled={false}
      onRefresh={() => void refetch()}
      refreshing={isRefetching}
      ListHeaderComponent={
        <View style={styles.header}>
          <View style={styles.titleRow}>
            <Text style={styles.title}>Materials</Text>
            {/* Nothing in the cart, nothing to say about it. */}
            {count > 0 && (
              <Pressable
                style={styles.cartButton}
                onPress={() => router.push('/cart')}
                accessibilityRole="button"
              >
                <Text style={styles.cartButtonText}>
                  Cart · {count} {count === 1 ? 'item' : 'items'}
                </Text>
              </Pressable>
            )}
          </View>
          <SessionBar />
          <DeliverTo />

          {isPending && <ActivityIndicator style={styles.spinner} />}

          {error && (
            <View style={styles.error} accessibilityRole="alert">
              <Text style={styles.errorText}>{error.message}</Text>
              <Text style={styles.errorHint}>
                On a real device, localhost is the phone. Set EXPO_PUBLIC_API_BASE_URL to this
                machine&apos;s address on the network.
              </Text>
            </View>
          )}
        </View>
      }
      ListEmptyComponent={
        !isPending && !error ? (
          <Text style={styles.muted}>
            Nobody delivers materials to this pincode yet. Try another, or check back.
          </Text>
        ) : null
      }
      renderSectionHeader={({ section }) => <Text style={styles.section}>{section.title}</Text>}
      renderItem={({ item }) => <SkuRow sku={item} />}
    />
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, paddingTop: 64, paddingBottom: 40, gap: 10 },
  header: { gap: 12, marginBottom: 4 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  title: { fontSize: 28, fontWeight: '800', color: '#0f172a' },
  cartButton: { backgroundColor: '#0f172a', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8 },
  cartButtonText: { color: '#fff', fontWeight: '800', fontSize: 12 },
  spinner: { marginTop: 24 },
  section: {
    fontSize: 11,
    fontWeight: '800',
    color: '#64748b',
    textTransform: 'uppercase',
    marginTop: 18,
    marginBottom: 4,
  },
  sessionRow: {
    gap: 8,
    backgroundColor: '#fff',
    borderColor: '#e2e8f0',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  sessionText: { fontSize: 13, color: '#334155', flexShrink: 1 },
  deliverTo: {
    backgroundColor: '#fff',
    borderColor: '#e2e8f0',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 6,
  },
  deliverRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  label: { fontSize: 11, fontWeight: '700', color: '#64748b', textTransform: 'uppercase' },
  pincodeInput: {
    flex: 1,
    borderColor: '#cbd5e1',
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 15,
    letterSpacing: 2,
    color: '#0f172a',
  },
  sessionActions: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 14, rowGap: 8 },
  sessionAction: { fontSize: 13, fontWeight: '800', color: '#0f172a' },
  row: {
    flexDirection: 'row',
    gap: 12,
    backgroundColor: '#fff',
    borderColor: '#e2e8f0',
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
  },
  rowOut: { opacity: 0.55 },
  rowPressed: { backgroundColor: '#f1f5f9' },
  rowBody: { flex: 1, gap: 2 },
  thumb: { width: 56, height: 56, borderRadius: 8, backgroundColor: '#f1f5f9' },
  thumbEmpty: { borderColor: '#e2e8f0', borderWidth: 1 },
  brand: { fontSize: 11, fontWeight: '700', color: '#64748b', textTransform: 'uppercase' },
  name: { fontSize: 14, fontWeight: '700', color: '#0f172a' },
  spec: { fontSize: 12, color: '#64748b' },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6, marginTop: 4 },
  price: { fontSize: 17, fontWeight: '800', color: '#0f172a' },
  unit: { fontSize: 11, color: '#64748b' },
  mrp: { fontSize: 11, color: '#94a3b8', textDecorationLine: 'line-through' },
  muted: { fontSize: 11, color: '#64748b' },
  error: { backgroundColor: '#fff1f2', borderColor: '#fecdd3', borderWidth: 1, borderRadius: 12, padding: 14, gap: 6 },
  errorText: { color: '#9f1239', fontWeight: '700', fontSize: 13 },
  errorHint: { color: '#9f1239', fontSize: 11 },
});
