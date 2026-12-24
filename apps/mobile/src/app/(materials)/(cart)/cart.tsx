import { Redirect, Stack, router } from 'expo-router';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { priceCart, type PricedLine } from '@/features/cart/cart';
import { useCart } from '@/features/cart/cartStore';
import { useBasketSkus } from '@/features/catalogue/useCatalogue';
import { MATERIALS_ORDERING } from '@/features/marketplace/materialsOrdering';
import { formatINR } from '@buybuild/utils/formatters';
import { PAGE_END, useTabBarSpace } from '@/features/navigation/tabBarSpace';
import { colors, fonts, minTouch, radius } from '@/lib/theme';

/**
 * What is in the basket, priced from the catalogue.
 *
 * The lines hold a SKU and a quantity and nothing else, so the prices here are
 * today's rather than the ones that were showing when something was added.
 *
 * The total is calculated the way the server calculates it — rounded per line,
 * because cement is taxed at 28% and steel at 18% — but it is still this
 * app's arithmetic. Checkout shows the server's number, and that one is the
 * one that gets charged. Delivery is not here at all: it needs a pincode.
 */
function Cart() {
  const tabSpace = useTabBarSpace();
  const { lines, setLineQuantity, remove, heldSellers, attempts } = useCart();
  const { data, error, isPending } = useBasketSkus(lines);

  const totals = priceCart(lines, data ?? []);

  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentInsetAdjustmentBehavior="automatic" contentContainerStyle={[styles.page, { paddingBottom: PAGE_END + tabSpace }]}>
      <Stack.Screen options={{ headerShown: true, title: 'Cart' }} />

      {isPending && <ActivityIndicator color={colors.muted} style={styles.spinner} />}

      {error && (
        <View style={styles.error} accessibilityRole="alert">
          <Text style={styles.errorText}>{error.message}</Text>
        </View>
      )}

      {!isPending && lines.length === 0 && (
        <View style={styles.empty}>
          <Text style={styles.emptyText}>Your cart is empty.</Text>
          <Pressable onPress={() => router.navigate('/materials')} accessibilityRole="button">
            <Text style={styles.link}>Browse materials</Text>
          </Pressable>
        </View>
      )}

      {/* Two sellers make two orders, delivered separately: say so before checkout (screen 16). */}
      {totals.groups.length > 1 && (
        <Text style={styles.note}>
          From {totals.groups.length} sellers, so this becomes {totals.groups.length} orders. Items from each
          seller are sent separately.
        </Text>
      )}

      {totals.groups.map((group) => (
        <View key={group.sellerKey} style={styles.group}>
          <Text style={styles.groupTitle} accessibilityRole="header">
            Sold by {group.sellerName}
          </Text>
          {/* Changing these before we hear back could turn a retry into a second order. */}
          {heldSellers.includes(group.sellerKey) && (
            <Text style={styles.muted}>
              We didn’t hear back about this order at checkout, so these are locked. Go to checkout
              and press Place order to check it.
            </Text>
          )}
          {group.lines.map((line) => (
            <CartLineCard
              key={line.sku.offerId}
              line={line}
              setLineQuantity={setLineQuantity}
              remove={remove}
              isLocked={heldSellers.includes(group.sellerKey)}
            />
          ))}
        </View>
      ))}

      {/* Held but no longer priced (an item became unavailable): still to check at checkout. */}
      {Object.entries(attempts())
        .filter(
          ([sellerKey]) =>
            heldSellers.includes(sellerKey) && !totals.groups.some((group) => group.sellerKey === sellerKey),
        )
        .map(([sellerKey, held]) => (
          <View key={sellerKey} style={styles.group}>
            <Text style={styles.groupTitle} accessibilityRole="header">
              Sold by {held.sellerName}
            </Text>
            <Text style={styles.muted}>
              {held.label}: we didn’t hear back about this order at checkout. Go to checkout and press
              Place order to check it.
            </Text>
          </View>
        ))}

      {(totals.lines.length > 0 || heldSellers.length > 0) && (
        <View style={styles.summary}>
          <Line label="Subtotal" value={formatINR(totals.subtotalPaise)} />
          <Line label="GST" value={formatINR(totals.gstPaise)} />
          <Line label="Total before delivery" value={formatINR(totals.totalPaise)} strong />
          <Text style={styles.muted}>
            Delivery is quoted at checkout — it depends on the pincode, and some are not served
            at all.
          </Text>

          <Pressable
            style={styles.button}
            onPress={() => router.push('/checkout')}
            accessibilityRole="button"
          >
            <Text style={styles.buttonText}>Checkout</Text>
          </Pressable>
        </View>
      )}
    </ScrollView>
  );
}

function CartLineCard({
  line: { sku, quantity, subtotalPaise },
  setLineQuantity,
  remove,
  isLocked,
}: {
  line: PricedLine;
  setLineQuantity: (offerId: string, quantity: number, minOrderQty: number) => void;
  remove: (offerId: string) => void;
  isLocked: boolean;
}) {
  return (
<View style={styles.row}>
      <View style={styles.rowHead}>
        <View style={styles.rowTitle}>
          <Text style={styles.brand}>{sku.brand}</Text>
          <Text style={styles.name}>{sku.name}</Text>
          <Text style={styles.muted}>
            {formatINR(sku.pricePaise)} per {sku.unit} · {sku.gstRateBp / 100}% GST
          </Text>
        </View>
        <Text style={styles.lineTotal}>{formatINR(subtotalPaise)}</Text>
      </View>

      <View style={styles.quantityRow}>
        <Pressable
          style={[styles.step, isLocked && styles.locked]}
          onPress={() => setLineQuantity(sku.offerId, quantity - 1, sku.minOrderQty ?? 1)}
          disabled={isLocked}
          accessibilityRole="button"
          accessibilityState={{ disabled: isLocked }}
          accessibilityLabel={`Reduce ${sku.name}`}
        >
          <Text style={styles.stepText}>−</Text>
        </Pressable>

        <Text style={styles.quantity}>
          {quantity} {sku.unit}
        </Text>

        <Pressable
          style={[styles.step, isLocked && styles.locked]}
          onPress={() => setLineQuantity(sku.offerId, quantity + 1, sku.minOrderQty ?? 1)}
          disabled={isLocked}
          accessibilityRole="button"
          accessibilityState={{ disabled: isLocked }}
          accessibilityLabel={`Add another ${sku.name}`}
        >
          <Text style={styles.stepText}>+</Text>
        </Pressable>

        <Pressable
          style={[styles.removeButton, isLocked && styles.locked]}
          onPress={() => remove(sku.offerId)}
          disabled={isLocked}
          accessibilityRole="button"
          accessibilityState={{ disabled: isLocked }}
          accessibilityLabel={`Remove ${sku.name}`}
        >
          <Text style={styles.remove}>Remove</Text>
        </Pressable>
      </View>

      {/*
        Stepping down from the minimum removes the line, so say so before
        it happens rather than letting a card vanish under a thumb.
      */}
      {quantity === sku.minOrderQty && sku.minOrderQty > 1 && (
        <Text style={styles.muted}>
          Minimum order is {sku.minOrderQty} {sku.unit}. Going lower removes it.
        </Text>
      )}
    </View>
  );
}

function Line({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <View style={styles.summaryRow}>
      <Text style={[styles.summaryLabel, strong && styles.strong]}>{label}</Text>
      <Text style={[styles.summaryValue, strong && styles.strong]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, gap: 10, backgroundColor: colors.page },
  spinner: { marginTop: 24 },
  note: { fontSize: 13, fontFamily: fonts.regular, color: colors.ink },
  group: { gap: 10 },
  groupTitle: { fontSize: 11, fontFamily: fonts.bold, color: colors.muted, textTransform: 'uppercase', marginTop: 6 },
  empty: { alignItems: 'center', gap: 8, paddingVertical: 48 },
  emptyText: { fontSize: 14, fontFamily: fonts.regular, color: colors.muted },
  link: { color: colors.ink, fontFamily: fonts.bold, fontSize: 13 },
  row: {
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: radius.control,
    padding: 14,
    gap: 10,
  },
  rowHead: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  rowTitle: { flex: 1, gap: 2 },
  brand: { fontSize: 11, fontFamily: fonts.bold, color: colors.muted, textTransform: 'uppercase' },
  name: { fontSize: 14, fontFamily: fonts.bold, color: colors.ink },
  muted: { fontSize: 11, fontFamily: fonts.regular, color: colors.muted },
  lineTotal: { fontSize: 16, fontFamily: fonts.bold, color: colors.ink },
  quantityRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  step: {
    width: minTouch,
    height: minTouch,
    borderRadius: radius.control,
    borderColor: colors.controlLine,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepText: { fontSize: 18, fontFamily: fonts.bold, color: colors.ink },
  quantity: { fontSize: 14, fontFamily: fonts.bold, color: colors.ink, minWidth: 80, textAlign: 'center' },
  // Dimmed, beside the note saying why: not colour alone.
  locked: { opacity: 0.4 },
  removeButton: { marginLeft: 'auto', minHeight: minTouch, justifyContent: 'center' },
  remove: { fontSize: 12, fontFamily: fonts.bold, color: colors.danger },
  summary: {
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: radius.card,
    padding: 14,
    gap: 8,
    marginTop: 8,
  },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between' },
  summaryLabel: { fontSize: 13, fontFamily: fonts.regular, color: colors.muted },
  summaryValue: { fontSize: 13, fontFamily: fonts.bold, color: colors.ink },
  strong: { fontSize: 15, fontFamily: fonts.bold, color: colors.ink },
  button: {
    backgroundColor: colors.action,
    borderRadius: radius.control,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 8,
  },
  buttonText: { color: colors.onAction, fontFamily: fonts.bold, fontSize: 14 },
  error: { backgroundColor: colors.dangerPale, borderColor: colors.danger, borderWidth: 1, borderRadius: radius.card, padding: 14 },
  errorText: { color: colors.danger, fontFamily: fonts.bold, fontSize: 13 },
});

/**
 * While materials take enquiries instead of orders (MATERIALS_ORDERING), the
 * cart isn't reachable from anywhere in the app, and a deep link to it lands
 * on the Materials home rather than on a cart that can't be finished.
 */
export default function CartRoute() {
  return MATERIALS_ORDERING ? <Cart /> : <Redirect href="/materials" />;
}
