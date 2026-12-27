import { useEffect, useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Redirect, Stack, router, useIsFocused, useLocalSearchParams } from 'expo-router';
import {
  AccessibilityInfo,
  AppState,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import type { Order } from '@buybuild/contracts/types';
import { formatINR, formatPhone } from '@buybuild/utils/formatters';
import { openSitePage } from '@/features/account/legalLinks';
import { sellerLabel } from '@/features/cart/cart';
import { IconRow } from '@/features/catalogue/IconRow';
import { MATERIALS_ORDERING } from '@/features/marketplace/materialsOrdering';
import { manyOf } from '@/features/marketplace/productWords';
import { PAGE_END, useTabBarSpace } from '@/features/navigation/tabBarSpace';
import { Bill } from '@/features/orders/Bill';
import { canCancel, deliveryCodeToShow } from '@/features/orders/orderDisplay';
import { DeliveryCode, OrderProgress, OrderStatus } from '@/features/orders/OrderParts';
import { cancelOrder, getOrder } from '@/features/orders/orders.client';
import { Button } from '@/features/ui/Button';
import { ConfirmSheet } from '@/features/ui/ConfirmSheet';
import { HousePanel } from '@/features/ui/HousePanel';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { HeaderButton, ScreenHeader } from '@/features/ui/ScreenHeader';
import { ScreenState } from '@/features/ui/ScreenState';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { TextLink } from '@/features/ui/TextLink';
import { formatShortDate } from '@/lib/dates';
import { isOffline } from '@/lib/network';
import { pageEdge, refreshColors, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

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
  const c = useColors();
  const tabSpace = useTabBarSpace();
  const { code, placed } = useLocalSearchParams<{ code: string; placed?: string }>();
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
  const [isCancelling, setCancelling] = useState(false);

  const {
    data: order,
    error,
    isPending,
    refetch,
  } = useQuery({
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
      setCancelling(false);
      AccessibilityInfo.announceForAccessibility(`Order ${cancelled.orderCode} cancelled.`);
    },
    // The sheet shows the server's own reason: a payment still going through, or
    // the order paid or cancelled meanwhile. Reload so the screen shows which.
    onError: () => void refetch(),
  });
  // Only a pull shows the spinner; the background reload above stays quiet.
  const [isPulling, setIsPulling] = useState(false);
  const pull = () => {
    setIsPulling(true);
    void refetch().finally(() => setIsPulling(false));
  };

  if (isPending) {
    return (
      <Page title="Order">
        <View style={styles.loading}>
          <LoadingSkeleton label="Loading your order" variant="row" count={3} />
        </View>
      </Page>
    );
  }

  // Only when there is nothing to show. A failed reload keeps what was last
  // loaded on screen: the buyer may be in a basement with the driver at the
  // door, and the code they already have is still the right one.
  if (!order) {
    const isUnsent = error !== null && isOffline(error);
    return (
      <Page title="Order">
        <ScreenState
          kind={isUnsent ? 'offline' : 'error'}
          title={isUnsent ? 'You seem to be offline' : 'Couldn’t load this order'}
          message={
            isUnsent
              ? 'Check your connection and try again.'
              : error
                ? error.message
                : 'That order does not exist.'
          }
          action={{ label: 'Try again', onPress: () => void refetch() }}
        />
      </Page>
    );
  }

  const deliveryCode = deliveryCodeToShow(order);
  const placedOn = formatShortDate(order.placedAt);

  return (
    <Page title={order.orderCode} subtitle={placedOn ? `Placed ${placedOn}` : undefined}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[styles.page, { paddingBottom: PAGE_END + tabSpace }]}
        refreshControl={
          <RefreshControl {...refreshColors} refreshing={isPulling} onRefresh={pull} />
        }
      >
        {error ? (
          <Text style={[textStyles.note, styles.problem, { color: c.danger }]}>
            Could not refresh. Showing what was last loaded.
          </Text>
        ) : null}
        {/* Straight from checkout, while it is still only placed: say it went through. */}
        {placed === '1' && order.status === 'placed' ? (
          <View style={styles.placed}>
            <HousePanel
              look="good"
              icon="check"
              title="Order placed"
              message={`${sellerLabel(order.sellerName)} has your order. You chose ${order.deliverySlot}.`}
              isAlert
            />
          </View>
        ) : (
          <OrderStatus order={order} />
        )}
        {deliveryCode === null ? null : <DeliveryCode code={deliveryCode} />}
        {canCancel(order) ? <NotPaid onCancel={() => setCancelling(true)} /> : null}
        <OrderProgress order={order} />
        <Items order={order} />
        <Bill
          title="Bill"
          rows={[
            { label: 'Materials', value: formatINR(order.subtotalPaise) },
            { label: 'GST', value: formatINR(order.gstPaise) },
            // Free above a threshold in some pincodes, so zero is a real answer.
            {
              label: 'Delivery',
              value: order.deliveryPaise === 0 ? 'Free' : formatINR(order.deliveryPaise),
            },
            // What was charged stays the total; what went back is said, not subtracted.
            ...((order.refundedPaise ?? 0) > 0
              ? [{ label: 'Refunded', value: formatINR(order.refundedPaise ?? 0) }]
              : []),
            { label: 'Total', value: formatINR(order.totalPaise), isStrong: true },
          ]}
        />
        <OverlapCard>
          <IconRow
            icon="pin"
            title={order.deliveryName}
            detail={`${order.deliveryAddress}, ${order.deliveryPincode}`}
          />
          <IconRow
            icon="phone"
            title={formatPhone(order.deliveryPhone)}
            detail="The number for this delivery"
            isRuled
          />
          <IconRow
            icon="clock"
            title={order.deliverySlot}
            detail="The time chosen when it was ordered"
            isRuled
          />
        </OverlapCard>
        <View style={styles.back}>
          <TextLink
            label="Back to materials"
            variant="low"
            onPress={() => router.navigate('/materials')}
          />
        </View>
      </ScrollView>
      {/* Outside the unpaid card: a refused cancel may reload the order as paid, and the reason must stay on screen. */}
      <ConfirmSheet
        isVisible={isCancelling}
        title={`Cancel order ${order.orderCode}?`}
        message="Nothing has been paid, so nothing will be charged. This can’t be undone: to buy these materials later, place a new order."
        cancelLabel="Keep order"
        confirmLabel="Cancel order"
        isDestructive
        isKeepFirst
        isLoading={cancel.isPending}
        error={cancel.error?.message}
        onConfirm={() => cancel.mutate()}
        onClose={() => {
          cancel.reset();
          setCancelling(false);
        }}
      />
    </Page>
  );
}

function Page({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title, headerShown: false }} />
      <ScreenHeader
        leading="back"
        isPinned
        title={title}
        subtitle={subtitle}
        right={
          <HeaderButton icon="help" label="Get help" onPress={() => router.push('/support')} />
        }
      />
      {children}
    </View>
  );
}

/**
 * Placing and paying are deliberately separate. If they were one action,
 * a customer who abandoned the payment would lose an order the server had
 * already priced and stored, and would have to fill the form again.
 *
 * Paying in the app needs the Cashfree SDK (a new dependency, D-2), so
 * for now it is paid on the website. App Review 3.1.3(e): physical goods
 * are paid for outside in-app purchase, so pointing there is allowed.
 */
function NotPaid({ onCancel }: { onCancel: () => void }) {
  const c = useColors();
  return (
    <OverlapCard>
      <SectionTitle title="Not paid yet" variant="heading" />
      <Text style={[textStyles.body, styles.unpaid, { color: c.ink }]}>
        Pay for this order on the website: sign in, open Your orders and choose Pay now. An order
        not paid within 3 days is cancelled.
      </Text>
      <View style={styles.buttons}>
        <Button
          label="Pay on the website"
          onPress={() => openSitePage('/account/orders')}
          accessibilityHint="Opens the website in your browser."
        />
        <Button label="Cancel order" variant="secondary" onPress={onCancel} />
      </View>
    </OverlapCard>
  );
}

/** What was bought and from whom. The order keeps no pictures, so the rows have none. */
function Items({ order }: { order: Order }) {
  const c = useColors();
  return (
    <OverlapCard>
      <IconRow icon="shop" title={sellerLabel(order.sellerName)} detail="Sold this order" />
      {order.items.map((item) => (
        <View key={item.offerId} style={[styles.item, { borderTopColor: c.line }]} accessible>
          <View style={styles.itemWords}>
            <Text style={[textStyles.rowTitle, { color: c.ink }]}>{item.name}</Text>
            <Text style={[textStyles.note, { color: c.muted }]}>
              {`${item.quantity} ${item.quantity === 1 ? item.unit : manyOf(item.unit)} at ${formatINR(item.unitPricePaise)}, plus ${item.gstRateBp / 100}% GST`}
            </Text>
          </View>
          <Text style={[textStyles.rowTitle, { color: c.ink }]}>
            {formatINR(item.lineSubtotalPaise)}
          </Text>
        </View>
      ))}
    </OverlapCard>
  );
}

/**
 * While materials take enquiries instead of orders (MATERIALS_ORDERING), a
 * link to this screen goes to Materials, as the cart and checkout do.
 */
export default function OrderScreen() {
  return MATERIALS_ORDERING ? <OrderDetail /> : <Redirect href="/materials" />;
}

const styles = StyleSheet.create({
  placed: { paddingVertical: 24 },
  screen: { flex: 1 },
  loading: { padding: pageEdge },
  page: { paddingHorizontal: pageEdge },
  problem: { marginTop: 12, textAlign: 'center' },
  unpaid: { marginTop: 6 },
  buttons: { marginTop: 14, gap: 10 },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    borderTopWidth: 1,
  },
  itemWords: { flex: 1, gap: 1 },
  back: { marginTop: 12, alignItems: 'center' },
});
