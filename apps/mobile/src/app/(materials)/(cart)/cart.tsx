import { useState } from 'react';
import { Redirect, Stack, router } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { formatINR } from '@buybuild/utils/formatters';
import { priceCart } from '@/features/cart/cart';
import { CartLineCard } from '@/features/cart/CartLineCard';
import { useCart } from '@/features/cart/cartStore';
import { TintCard } from '@/features/catalogue/TintCard';
import { useBasketSkus } from '@/features/catalogue/useCatalogue';
import { MATERIALS_ORDERING } from '@/features/marketplace/materialsOrdering';
import { PAGE_END, useTabBarSpace } from '@/features/navigation/tabBarSpace';
import { Bill } from '@/features/orders/Bill';
import { Button } from '@/features/ui/Button';
import { ConfirmSheet } from '@/features/ui/ConfirmSheet';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { ScreenState } from '@/features/ui/ScreenState';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { pageEdge, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

const itemCount = (count: number) => `${count} ${count === 1 ? 'item' : 'items'}`;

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
  const c = useColors();
  const tabSpace = useTabBarSpace();
  const { lines, setLineQuantity, remove, removeLines, heldSellers, attempts } = useCart();
  const { data, error, isPending, refetch } = useBasketSkus(lines);

  const [isClearing, setClearing] = useState(false);

  const totals = priceCart(lines, data ?? []);
  const { groups } = totals;
  const [first] = groups;
  const from = groups.length > 1 ? `${groups.length} shops` : first?.sellerName;

  // Held but no longer priced (an item became unavailable): still to check at checkout.
  const heldElsewhere = Object.entries(attempts()).filter(
    ([sellerKey]) =>
      heldSellers.includes(sellerKey) && !groups.some((group) => group.sellerKey === sellerKey),
  );

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title: 'Basket', headerShown: false }} />
      <ScreenHeader
        isPinned
        title="Basket"
        subtitle={from ? `${itemCount(totals.lines.length)} from ${from}` : undefined}
        right={
          // An unanswered order's items are locked, here as on their cards.
          lines.length > 0 && heldSellers.length === 0 ? (
            <Button
              label="Clear"
              accessibilityLabel="Clear basket"
              variant="secondary"
              size="small"
              onPress={() => setClearing(true)}
            />
          ) : null
        }
      />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingBottom: PAGE_END + tabSpace }}
      >
        {!isPending && lines.length === 0 ? (
          <ScreenState
            kind="empty"
            icon="lorry"
            title="Your lorry is empty"
            message="Add cement, steel or sand. What you pick from one shop comes together."
            action={{ label: 'Shop materials', onPress: () => router.navigate('/materials') }}
          />
        ) : null}

        <View style={styles.page}>
          {isPending ? (
            <LoadingSkeleton label="Loading your basket" variant="row" count={2} />
          ) : null}

          {error ? (
            <View style={styles.note}>
              <TintCard icon="warning" title="Couldn’t load prices" detail={error.message}>
                <Button
                  label="Try again"
                  variant="dark"
                  size="small"
                  onPress={() => void refetch()}
                />
              </TintCard>
            </View>
          ) : null}

          {/* Two sellers make two orders, delivered separately: say so before checkout (screen 16). */}
          {groups.length > 1 ? (
            <View style={styles.note}>
              <TintCard
                icon="lorry"
                title={`${groups.length} shops, ${groups.length} orders`}
                detail="Each shop sends its own items, so they can come at different times."
              />
            </View>
          ) : null}

          {groups.map((group) => {
            const isHeld = heldSellers.includes(group.sellerKey);
            return (
              <View key={group.sellerKey} style={styles.group}>
                <SectionTitle title={group.sellerName} />
                {/* Changing these before we hear back could turn a retry into a second order. */}
                {isHeld ? (
                  <Text style={[textStyles.note, { color: c.ink }]}>
                    We didn’t hear back about this order at checkout, so these are locked. Go to
                    checkout and press Place order to check it.
                  </Text>
                ) : null}
                {group.lines.map((line) => (
                  <CartLineCard
                    key={line.sku.offerId}
                    line={line}
                    setLineQuantity={setLineQuantity}
                    remove={remove}
                    isLocked={isHeld}
                  />
                ))}
              </View>
            );
          })}

          {heldElsewhere.map(([sellerKey, held]) => (
            <View key={sellerKey} style={styles.group}>
              <SectionTitle title={held.sellerName} />
              <Text style={[textStyles.note, { color: c.ink }]}>
                {held.label}: we didn’t hear back about this order at checkout. Go to checkout and
                press Place order to check it.
              </Text>
            </View>
          ))}

          {totals.lines.length > 0 || heldSellers.length > 0 ? (
            <Bill
              title="Your bill"
              rows={[
                { label: 'Materials', value: formatINR(totals.subtotalPaise) },
                { label: 'GST', value: formatINR(totals.gstPaise) },
                { label: 'Before delivery', value: formatINR(totals.totalPaise), isStrong: true },
              ]}
            >
              <Text style={[textStyles.note, { color: c.muted }]}>
                Delivery depends on your pincode, and some places are not served. You see it before
                you order.
              </Text>
              <Button label="Checkout" onPress={() => router.push('/checkout')} />
            </Bill>
          ) : null}
        </View>
      </ScrollView>
      <ConfirmSheet
        isVisible={isClearing}
        title="Clear your basket?"
        message="Everything in it is taken out. You can add it again from the shop."
        confirmLabel="Clear basket"
        isDestructive
        cancelLabel="Keep it"
        onConfirm={() => {
          // Not `clear`: an order still being sent needs its key, or a retry could place it twice.
          removeLines(lines.map((line) => line.offerId));
          setClearing(false);
        }}
        onClose={() => setClearing(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  page: { paddingHorizontal: pageEdge },
  note: { marginTop: 12 },
  group: { marginTop: 20 },
});

/**
 * While materials take enquiries instead of orders (MATERIALS_ORDERING), the
 * cart isn't reachable from anywhere in the app, and a deep link to it lands
 * on the Materials home rather than on a cart that can't be finished.
 */
export default function CartRoute() {
  return MATERIALS_ORDERING ? <Cart /> : <Redirect href="/materials" />;
}
