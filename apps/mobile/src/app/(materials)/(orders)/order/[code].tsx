import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Redirect, Stack, router, useIsFocused, useLocalSearchParams } from 'expo-router';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Alert,
  AppState,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { MATERIALS_ORDERING } from '@/features/marketplace/materialsOrdering';
import { PAGE_END, useTabBarSpace } from '@/features/navigation/tabBarSpace';
import {
  ORDER_STATUS,
  paymentLine,
  canCancel,
  deliveryCodeToShow,
  spokenDigits,
} from '@/features/orders/orderDisplay';
import { cancelOrder, getOrder } from '@/features/orders/orders.client';
import { openSitePage } from '@/features/account/legalLinks';
import { Button } from '@/features/ui/Button';
import { formatINR } from '@buybuild/utils/formatters';
import { colors, fonts, radius, refreshColors } from '@/lib/theme';

const DELIVERY_CODE_ADVICE =
  "Read this to the driver when your materials arrive. Don't share it before then.";

/**
 * The order as the server priced and stored it.
 *
 * Every number here is the server's. The cart and checkout show this app's
 * arithmetic and label it an estimate; this is the one that gets charged, and
 * the only place delivery appears at all — it is quoted from the pincode.
 *
 * The lines are a snapshot taken when the order was placed, so repricing the
 * catalogue never alters an order somebody already has.
 */
function OrderDetail() {
  const tabSpace = useTabBarSpace();
  const { code } = useLocalSearchParams<{ code: string }>();
  // Reload in the background only while somebody is looking: not from a
  // screen left behind in the stack, and not from an app in the background.
  const isFocused = useIsFocused();
  const [appState, setAppState] = useState(AppState.currentState);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', setAppState);
    return () => subscription.remove();
  }, []);
  const isWatching = isFocused && appState === 'active';
  const queryClient = useQueryClient();

  const { data: order, error, isPending, refetch } = useQuery({
    queryKey: ['order', code],
    queryFn: () => getOrder(code),
    // A buyer waiting for the driver needs the code to appear without having to
    // think of pulling: Apple's refresh guidance is not to make people start
    // every update. Stops once the order can no longer change.
    refetchInterval: (query) => {
      if (!isWatching) return false;
      const status = query.state.data?.status;
      return status === 'delivered' || status === 'cancelled' ? false : 60_000;
    },
  });
  const cancel = useMutation({
    // A reload already on its way could land after the cancel and put the old,
    // unpaid order back on screen; stop it first.
    onMutate: () => queryClient.cancelQueries({ queryKey: ['order', code] }),
    mutationFn: () => cancelOrder(code),
    onSuccess: (cancelled) => {
      queryClient.setQueryData(['order', code], cancelled);
      void queryClient.invalidateQueries({ queryKey: ['my-orders'] });
      AccessibilityInfo.announceForAccessibility(`Order ${cancelled.orderCode} cancelled.`);
    },
    onError: (failure) => {
      // The server's own reason: a payment still going through, or the order
      // paid or cancelled meanwhile. Reload so the screen shows which.
      Alert.alert('Couldn’t cancel this order', failure.message);
      void refetch();
    },
  });
  // Only a pull shows the spinner; the background reload above stays quiet.
  const [isPulling, setIsPulling] = useState(false);
  const pull = () => {
    setIsPulling(true);
    void refetch().finally(() => setIsPulling(false));
  };

  if (isPending) {
    return (
      <View style={styles.centre}>
        <Stack.Screen options={{ headerShown: true, title: 'Order' }} />
        <ActivityIndicator color={colors.muted} />
      </View>
    );
  }

  // Only when there is nothing to show. A failed reload keeps what was last
  // loaded on screen: the buyer may be in a basement with the driver at the
  // door, and the code they already have is still the right one.
  if (!order) {
    return (
      <View style={styles.centre}>
        <Stack.Screen options={{ headerShown: true, title: 'Order' }} />
        <Text style={styles.errorText}>{error ? error.message : 'That order does not exist.'}</Text>
      </View>
    );
  }

  const deliveryCode = deliveryCodeToShow(order);

  // HIG Alerts: confirm an uncommon action that can't be undone, with a safe
  // way out. "Keep Order", not "Cancel", beside "Cancel Order"; and no
  // destructive style on the button that does what the person chose.
  const confirmCancel = () =>
    Alert.alert(
      `Cancel order ${order.orderCode}?`,
      'Nothing has been paid, so nothing will be charged. This can’t be undone: to buy these materials later, place a new order.',
      [
        { text: 'Keep Order', style: 'cancel' },
        { text: 'Cancel Order', onPress: () => cancel.mutate() },
      ],
    );

  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={[styles.page, { paddingBottom: PAGE_END + tabSpace }]}
      refreshControl={<RefreshControl {...refreshColors} refreshing={isPulling} onRefresh={pull} />}
    >
      <Stack.Screen options={{ headerShown: true, title: order.orderCode }} />

      {error && (
        <Text style={styles.errorText}>Could not refresh. Showing what was last loaded.</Text>
      )}

      <Text style={styles.title}>{ORDER_STATUS[order.status]}</Text>
      <Text style={styles.muted}>
        {order.orderCode} · {paymentLine(order)}
      </Text>

      {/*
        No order can be delivered without these digits. One element for the
        screen reader, the digits spelt out, so it never reads "four hundred
        eighty-two thousand".
      */}
      {deliveryCode !== null && (
        <View
          style={styles.codeCard}
          accessible
          accessibilityLabel={`Delivery code: ${spokenDigits(deliveryCode)}. ${DELIVERY_CODE_ADVICE}`}
        >
          <Text style={styles.cardTitle}>Delivery code</Text>
          <Text style={styles.code}>{deliveryCode}</Text>
          <Text style={styles.cardBody}>{DELIVERY_CODE_ADVICE}</Text>
        </View>
      )}

      <View style={styles.card}>
        {order.items.map((item) => (
          <View key={item.offerId} style={styles.item}>
            <View style={styles.itemBody}>
              <Text style={styles.itemName}>{item.name}</Text>
              <Text style={styles.muted}>
                {item.quantity} {item.unit} at {formatINR(item.unitPricePaise)} ·{' '}
                {item.gstRateBp / 100}% GST
              </Text>
            </View>
            <Text style={styles.itemTotal}>{formatINR(item.lineSubtotalPaise)}</Text>
          </View>
        ))}
      </View>

      <View style={styles.card}>
        <Row label="Subtotal" value={formatINR(order.subtotalPaise)} />
        <Row label="GST" value={formatINR(order.gstPaise)} />
        {/* Free above a threshold in some pincodes, so zero is a real answer. */}
        <Row
          label="Delivery"
          value={order.deliveryPaise === 0 ? 'Free' : formatINR(order.deliveryPaise)}
        />
        <Row label="Total" value={formatINR(order.totalPaise)} strong />
        {/* What was charged stays the total; what went back is said, not subtracted. */}
        {(order.refundedPaise ?? 0) > 0 && (
          <Row label="Refunded" value={formatINR(order.refundedPaise ?? 0)} />
        )}
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Delivering to</Text>
        <Text style={styles.cardBody}>
          {order.deliveryName} · {order.deliveryPhone}
          {'\n'}
          {order.deliveryAddress}
          {'\n'}
          {order.deliveryPincode}
          {'\n'}
          {order.deliverySlot}
        </Text>
      </View>

      {/*
        Placing and paying are deliberately separate. If they were one action,
        a customer who abandoned the payment would lose an order the server had
        already priced and stored, and would have to fill the form again.

        Paying in the app needs the Cashfree SDK (a new dependency, D-2), so
        for now it is paid on the website. App Review 3.1.3(e): physical goods
        are paid for outside in-app purchase, so pointing there is allowed.
      */}
      {canCancel(order) && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Not paid yet</Text>
          <Text style={styles.cardBody}>
            Pay for this order on the website: sign in, open Your orders and choose Pay now. An order
            not paid within 3 days is cancelled.
          </Text>
          <Button
            label="Pay on the website"
            variant="secondary"
            onPress={() => openSitePage('/account/orders')}
            accessibilityHint="Opens the website in your browser."
          />
          <Button
            label="Cancel order"
            variant="destructive"
            isLoading={cancel.isPending}
            onPress={confirmCancel}
          />
        </View>
      )}

      <Pressable onPress={() => router.navigate('/materials')} accessibilityRole="button">
        <Text style={styles.link}>Back to materials</Text>
      </Pressable>
    </ScrollView>
  );
}

/**
 * While materials take enquiries instead of orders (MATERIALS_ORDERING), a
 * link to this screen goes to Materials, as the cart and checkout do.
 */
export default function OrderScreen() {
  return MATERIALS_ORDERING ? <OrderDetail /> : <Redirect href="/materials" />;
}

function Row({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <View style={styles.summaryRow}>
      <Text style={[styles.summaryLabel, strong && styles.strong]}>{label}</Text>
      <Text style={[styles.summaryValue, strong && styles.strong]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, gap: 6, backgroundColor: colors.page },
  centre: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  title: { fontSize: 26, fontFamily: fonts.heading, color: colors.ink },
  muted: { fontSize: 12, fontFamily: fonts.regular, color: colors.muted },
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: radius.card,
    padding: 14,
    gap: 10,
    marginTop: 14,
  },
  codeCard: {
    backgroundColor: colors.raised,
    borderColor: colors.muted,
    borderWidth: 1,
    borderRadius: radius.card,
    padding: 16,
    gap: 6,
    marginTop: 14,
  },
  code: { fontSize: 36, fontFamily: fonts.heading, color: colors.ink, letterSpacing: 6 },
  cardTitle: { fontSize: 11, fontFamily: fonts.bold, color: colors.muted, textTransform: 'uppercase' },
  cardBody: { fontSize: 13, fontFamily: fonts.regular, color: colors.ink, lineHeight: 20 },
  item: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  itemBody: { flex: 1, gap: 2 },
  itemName: { fontSize: 14, fontFamily: fonts.bold, color: colors.ink },
  itemTotal: { fontSize: 14, fontFamily: fonts.bold, color: colors.ink },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  summaryLabel: { fontSize: 13, fontFamily: fonts.regular, color: colors.muted },
  summaryValue: { fontSize: 13, fontFamily: fonts.bold, color: colors.ink },
  strong: { fontSize: 16, fontFamily: fonts.bold, color: colors.ink },
  link: { color: colors.muted, fontFamily: fonts.bold, fontSize: 13, textAlign: 'center', paddingVertical: 16 },
  errorText: { color: colors.danger, fontFamily: fonts.bold, fontSize: 13, textAlign: 'center' },
});
