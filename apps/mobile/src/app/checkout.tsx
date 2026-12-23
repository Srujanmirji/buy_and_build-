import { useEffect, useRef, useState } from 'react';
import { useQueries, useQueryClient } from '@tanstack/react-query';
import { Redirect, Stack, router } from 'expo-router';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { priceCart } from '@/features/cart/cart';
import { useCart } from '@/features/cart/cartStore';
import {
  checkHeld,
  HeldCartChangedError,
  isUnanswered,
  pendingAfterFailure,
  ReplayedCancelledError,
} from '@/features/orders/checkoutAttempt';
import { checkoutDefaults, newIdempotencyKey } from '@/features/orders/idempotency';
import { PINCODE_NOT_SERVICEABLE, placeOrder, quoteOrder } from '@/features/orders/orders.client';
import { placeEachSeller, placeFailureMessage, type PlacedOrder, type SellerRequest } from '@/features/orders/placeGroups';
import { basketSummary, checkoutSummary, deliveryLine, quoteStateOf } from '@/features/orders/quote';
import { ApiError } from '@/lib/api';
import { useBasketSkus } from '@/features/catalogue/useCatalogue';
import { MATERIALS_ORDERING } from '@/features/marketplace/materialsOrdering';
import { usePush } from '@/features/notifications/PushProvider';
import { within } from '@/features/notifications/push';
import { KeyboardSafeView } from '@/features/ui/KeyboardSafeView';
import { useSession } from '@/lib/sessionContext';
import { colors, fonts, minTouch, radius } from '@/lib/theme';

/** The website's three, so an order placed on either reads the same in the console. */
const DELIVERY_SLOTS = [
  'Today, 2 PM – 6 PM',
  'Tomorrow, 8 AM – 12 PM',
  'Tomorrow, 2 PM – 6 PM',
];

const PINCODE = /^[1-9][0-9]{5}$/;

/**
 * A delivery quote that hasn't answered by now counts as failed, which never
 * blocks placing. With several sellers, placing waits for every answer, so
 * one stalled request must not hold the button off for good.
 */
const QUOTE_WAIT_MS = 15_000;

/** Said while a seller's order went unanswered, on screen and to screen readers. */
const HOLD_NOTE =
  'We didn’t hear back about this order, so it may already be placed. Press Place order to check — you won’t get two. Changes are locked until we hear back.';

/**
 * Where the order is placed.
 *
 * A basket becomes one order per seller, because each seller prices their own
 * delivery; the screen says so, and one Place order sends them one after
 * another, as the website does. Once a pincode is entered, the server quotes
 * each seller's order, from the same code that prices it, so the totals here
 * are the ones charged. Until then, or if a quote can't be had, the summary
 * says delivery is still to come; placing prices each order on the server
 * either way.
 */
function Checkout() {
  const { user } = useSession();
  const {
    lines,
    clear,
    removeLines,
    lastAttempt,
    rememberRequest,
    attempts,
    setAttempts,
    heldSellers,
    setHeldSellers,
    startOver,
  } = useCart();
  const queryClient = useQueryClient();
  const { offer: offerPush } = usePush();
  const { data, isPending: isCatalogueLoading, error: catalogueError } = useBasketSkus(lines);

  const totals = priceCart(lines, data ?? []);

  // After an attempt that may have gone through, the form comes back exactly as
  // it was sent, so a retry reuses that attempt's key.
  const [initial] = useState(() =>
    checkoutDefaults(lastAttempt(), user ?? null, DELIVERY_SLOTS[0] ?? ''),
  );
  const [fullName, setFullName] = useState(initial.fullName);
  const [phone, setPhone] = useState(initial.phone);
  const [pincode, setPincode] = useState(initial.pincode);
  const [address, setAddress] = useState(initial.address);
  const [slot, setSlot] = useState(initial.slot);
  const [error, setError] = useState('');
  const [isPlacing, setIsPlacing] = useState(false);
  // Orders already placed from this basket, kept across a retry after a
  // failure partway, so the buyer is told about every one of them.
  const [placedSoFar, setPlacedSoFar] = useState<PlacedOrder[]>([]);
  const page = useRef<ScrollView>(null);
  // A second tap lands before the screen redraws with isPlacing: this guard
  // takes effect at once, so one press is one set of requests.
  const isSending = useRef(false);
  // Once an order is placed, or one went unanswered, every order from this
  // checkout goes to the same address and slot: changing them now could
  // split it, or turn a retry into a second order.
  const isDeliveryLocked = placedSoFar.length > 0 || heldSellers.length > 0;

  const groups = totals.groups;
  const groupItems = groups.map((group) =>
    group.lines.map((line) => ({ offerId: line.sku.offerId, quantity: line.quantity })),
  );
  // Held sellers no longer orderable (an item became unavailable): still sent
  // by their key, so they're shown and counted, not left invisible.
  const heldElsewhere = Object.entries(attempts()).filter(
    ([sellerKey]) =>
      heldSellers.includes(sellerKey) && !groups.some((group) => group.sellerKey === sellerKey),
  );
  const orderCount = groups.length + heldElsewhere.length;
  const isPincodeValid = PINCODE.test(pincode);
  const canQuote = isPincodeValid && user != null;
  // One quote per seller, keyed on the pincode and that seller's items, so an
  // answer for an old basket is never shown for a new one.
  const quotes = useQueries({
    queries: groupItems.map((items) => ({
      queryKey: ['order-quote', pincode, items],
      queryFn: () => within(quoteOrder({ items, deliveryPincode: pincode }), QUOTE_WAIT_MS),
      enabled: canQuote,
      retry: false,
    })),
  });
  const quoteState = (index: number, itemCount: number) =>
    quoteStateOf({
      isPincodeValid,
      isSignedIn: user != null,
      itemCount,
      isCatalogueLoading,
      data: quotes[index]?.data,
      error: quotes[index]?.error,
    });
  const states = groupItems.map((items, index) => quoteState(index, items.length));
  // No groups yet: the catalogue is still loading or failed, or every offer in
  // the cart has gone. Nothing can be ordered until there is something to order.
  const summary =
    groups.length === 0
      ? {
          ...checkoutSummary(quoteState(-1, 0), totals),
          note: isCatalogueLoading
            ? null
            : catalogueError
              ? 'Couldn’t load prices for your cart. Go back and try again.'
              : 'These items aren’t available here any more. Check your cart.',
          canPlace: false,
        }
      : basketSummary(groups.map((group, index) => ({ estimate: group, state: states[index] ?? { kind: 'loading' } })));

  const submit = async () => {
    if (fullName.trim().length < 2) return setError('Please enter the name for delivery.');
    if (!/^[6-9][0-9]{9}$/.test(phone)) return setError('Enter a 10-digit mobile number.');
    if (!PINCODE.test(pincode)) return setError('Enter a 6-digit pincode.');
    if (address.trim().length < 10) return setError('Please enter the full delivery address.');

    // Signed out (an expired session): the held keys stay for when they sign
    // back in, untouched. Sending now would only be refused and lose them.
    if (!user) return setError('Sign in again to place your order. Nothing has been lost.');
    if (isSending.current) return;
    isSending.current = true;
    setIsPlacing(true);
    setError('');
    const fail = (message: string) => {
      setError(message);
      // The message is at the top and the button at the bottom: bring it into
      // view, and say it, since VoiceOver has no live regions.
      page.current?.scrollTo({ y: 0, animated: true });
      AccessibilityInfo.announceForAccessibility(message);
    };

    try {
      const delivery = {
        deliveryName: fullName.trim(),
        deliveryPhone: phone,
        deliveryPincode: pincode,
        deliveryAddress: address.trim(),
        deliverySlot: slot,
      };
      const userId = user.id;
      // Another account's keys mean nothing to the server for this one.
      setAttempts(
        Object.fromEntries(
          Object.entries(attempts()).filter(([, held]) => held.userId === '' || held.userId === userId),
        ),
      );
      const cartItems = lines.map((line) => ({ offerId: line.offerId, quantity: line.quantity }));
      // Ids and quantities only. Every amount is the server's to decide. A held
      // seller whose items are no longer orderable is still sent, by its key.
      const sellers: (SellerRequest & { label: string; orderable: string[] })[] = [
        ...groups.map((group, index) => ({
          sellerKey: group.sellerKey,
          sellerName: group.sellerName,
          label: group.lines.map((line) => `${line.sku.name} × ${line.quantity}`).join(', '),
          orderable: group.lines.map((line) => line.sku.offerId),
          request: { items: groupItems[index] ?? [], ...delivery },
        })),
        ...Object.entries(attempts())
          .filter(([sellerKey]) => !groups.some((group) => group.sellerKey === sellerKey))
          .map(([sellerKey, held]) => ({
            sellerKey,
            sellerName: held.sellerName,
            label: held.label,
            orderable: [],
            request: { items: held.items, ...delivery },
          })),
      ];
      // Every held seller is checked before anything is sent.
      for (const seller of sellers) {
        const held = attempts()[seller.sellerKey];
        if (held) checkHeld(held, seller.orderable, cartItems);
      }
      rememberRequest({ items: [], ...delivery });

      // The seller whose key this press made, if any: only that key may be
      // released by a refusal.
      let mintedFor: string | null = null;
      const result = await placeEachSeller(
        sellers,
        async (seller) => {
          const held = attempts()[seller.sellerKey];
          const items = held?.items ?? seller.request.items;
          const key = held?.key ?? newIdempotencyKey();
          mintedFor = held ? null : seller.sellerKey;
          if (!held) {
            const label = sellers.find((one) => one.sellerKey === seller.sellerKey)?.label ?? '';
            setAttempts({
              ...attempts(),
              [seller.sellerKey]: { key, userId, sellerName: seller.sellerName, label, items },
            });
          }
          const order = await placeOrder({ ...seller.request, items }, key);
          if (order.status === 'cancelled') {
            // A retry got back the first try's order, cancelled since.
            throw new ReplayedCancelledError(
              `${order.orderCode}, from your first try, has been cancelled. Press Place order again to order these items afresh.`,
            );
          }
          return order;
        },
        (seller) => {
          // Its items leave the cart, and its key goes: the same items
          // ordered later are a new order.
          const held = attempts()[seller.sellerKey];
          removeLines([...(held?.items ?? []), ...seller.request.items].map((item) => item.offerId));
          setAttempts(
            Object.fromEntries(Object.entries(attempts()).filter(([key]) => key !== seller.sellerKey)),
          );
        },
      );
      const placed = [...placedSoFar, ...result.placed];
      // Orders that went through show in Orders now, whatever happened to the rest.
      if (result.placed.length > 0) void queryClient.invalidateQueries({ queryKey: ['my-orders'] });

      if (result.failed) {
        setPlacedSoFar(placed);
        const cause = result.failed.error;
        const next = pendingAfterFailure(attempts(), result.failed.seller.sellerKey, mintedFor, cause);
        setAttempts(next);
        setHeldSellers(Object.keys(next));
        // A pincode nobody delivers to is not a fault, it is an answer — and it
        // is about one field, so it should not read like the order failed.
        const reason = isUnanswered(cause)
          ? 'We didn’t hear back. Press Place order again — you won’t get a second order.'
          : cause instanceof ApiError && cause.code === PINCODE_NOT_SERVICEABLE
            ? isDeliveryLocked
              ? `${cause.message} To deliver somewhere else, cancel the placed orders from your orders, or Start over.`
              : `${cause.message} Try a different pincode.`
            : cause instanceof Error
              ? cause.message
              : 'Could not place your order.';
        fail(
          placeFailureMessage({
            placed,
            totalOrders: placedSoFar.length + sellers.length,
            failedSeller: result.failed.seller.sellerName,
            reason,
          }),
        );
        return;
      }
      // Nothing placed is never a success: the cart stays as it is.
      if (placed.length === 0) return;

      clear();
      const [only] = placed;
      // One order opens it, with Pay; several open Orders, where each is paid.
      router.dismissTo(placed.length === 1 && only ? `/order/${only.orderCode}` : '/orders');
      // A first order is the moment to ask about push (N4); not again after.
      offerPush();
    } catch (cause) {
      // A held seller's cart no longer matches what was sent: nothing went out.
      if (cause instanceof HeldCartChangedError) fail(cause.message);
      else throw cause;
    } finally {
      isSending.current = false;
      setIsPlacing(false);
    }
  };

  // Opening checkout while held says so, for screen readers as for eyes.
  // Only when checkout opens: a hold that starts here is announced with its message.
  const [wasHeldOnOpen] = useState(() => heldSellers.length > 0);
  useEffect(() => {
    if (wasHeldOnOpen) AccessibilityInfo.announceForAccessibility(HOLD_NOTE);
  }, [wasHeldOnOpen]);

  // A held seller is checked by its key, whatever its quote says now, but
  // only it: every other seller still needs its quote to place, as before,
  // so a known refusal can't let part of the basket go through. And not
  // while prices are loading or failed, or the held seller sent alone would
  // end the checkout and lose the others' items unordered.
  const unheld = groups.flatMap((group, index) =>
    heldSellers.includes(group.sellerKey)
      ? []
      : [{ estimate: group, state: states[index] ?? ({ kind: 'loading' } as const) }],
  );
  const canPlace =
    heldSellers.length === 0
      ? summary.canPlace
      : !isCatalogueLoading &&
        !catalogueError &&
        user != null &&
        (unheld.length === 0 || basketSummary(unheld).canPlace);

  const confirmStartOver = () =>
    Alert.alert(
      'Start a new order?',
      'This order may already be placed. Starting over could place a second one, so check your orders first.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Start over',
          style: 'destructive',
          onPress: () => {
            startOver();
            setError('');
          },
        },
      ],
      { cancelable: true },
    );

  if (lines.length === 0 && heldSellers.length === 0) {
    return (
      <View style={styles.centre}>
        <Stack.Screen options={{ headerShown: true, title: 'Checkout' }} />
        {placedSoFar.length > 0 ? (
          // The rest was taken out after a failure partway: what did go through
          // must still be findable from here.
          <>
            <Text style={styles.muted}>
              Placed: {placedSoFar.map((order) => order.orderCode).join(', ')}. Nothing else is left
              to check out.
            </Text>
            <Pressable
              style={styles.removeGroup}
              onPress={() => router.dismissTo('/orders')}
              accessibilityRole="button"
            >
              <Text style={styles.link}>See your orders</Text>
            </Pressable>
          </>
        ) : (
          <Text style={styles.muted}>There is nothing to check out.</Text>
        )}
      </View>
    );
  }

  return (
    <KeyboardSafeView>
      <ScrollView ref={page} contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
        <Stack.Screen options={{ headerShown: true, title: 'Checkout' }} />

        {error !== '' && (
          <View style={styles.error} accessibilityRole="alert">
            <Text style={styles.errorText}>{error}</Text>
          </View>
        )}

        {heldSellers.length > 0 && !isPlacing && (
          <View style={styles.hold} accessibilityLiveRegion="polite">
            <Text style={styles.holdText}>{HOLD_NOTE}</Text>
            <Pressable
              style={styles.removeGroup}
              onPress={confirmStartOver}
              accessibilityRole="button"
              accessibilityHint="Asks before dropping the order we didn’t hear back about"
            >
              <Text style={styles.link}>Start over</Text>
            </Pressable>
          </View>
        )}
        {isDeliveryLocked && heldSellers.length === 0 && (
          <Text style={styles.muted}>
            Used for the orders already placed. To deliver somewhere else, cancel them from your orders
            and start again.
          </Text>
        )}

        <Text style={styles.label}>Name for delivery</Text>
        <TextInput
          style={[styles.input, isDeliveryLocked && styles.locked]}
          value={fullName}
          onChangeText={setFullName}
          placeholder="Full name"
          autoComplete="name"
          editable={!isPlacing && !isDeliveryLocked}
          accessibilityState={{ disabled: isPlacing || isDeliveryLocked }}
        />

        <Text style={styles.label}>Mobile number</Text>
        <TextInput
          style={[styles.input, isDeliveryLocked && styles.locked]}
          value={phone}
          onChangeText={(text) => setPhone(text.replace(/\D/g, '').slice(0, 10))}
          placeholder="98450 12345"
          keyboardType="number-pad"
          maxLength={10}
          editable={!isPlacing && !isDeliveryLocked}
          accessibilityState={{ disabled: isPlacing || isDeliveryLocked }}
        />

        <Text style={styles.label}>Pincode</Text>
        <TextInput
          style={[styles.input, isDeliveryLocked && styles.locked]}
          value={pincode}
          onChangeText={(text) => setPincode(text.replace(/\D/g, '').slice(0, 6))}
          placeholder="580020"
          keyboardType="number-pad"
          maxLength={6}
          editable={!isPlacing && !isDeliveryLocked}
          accessibilityState={{ disabled: isPlacing || isDeliveryLocked }}
        />

        <Text style={styles.label}>Delivery address</Text>
        <TextInput
          style={[styles.input, styles.multiline, isDeliveryLocked && styles.locked]}
          value={address}
          onChangeText={setAddress}
          placeholder="House or plot, street, area, landmark"
          multiline
          numberOfLines={3}
          editable={!isPlacing && !isDeliveryLocked}
          accessibilityState={{ disabled: isPlacing || isDeliveryLocked }}
        />

        <Text style={styles.label}>Delivery slot</Text>
        {DELIVERY_SLOTS.map((option) => (
          <Pressable
            key={option}
            style={[styles.slot, option === slot && styles.slotChosen, isDeliveryLocked && styles.locked]}
            onPress={() => setSlot(option)}
            disabled={isPlacing || isDeliveryLocked}
            accessibilityRole="radio"
            accessibilityState={{ selected: option === slot, disabled: isPlacing || isDeliveryLocked }}
          >
            <Text style={styles.slotText}>{option}</Text>
          </Pressable>
        ))}

        {groups.length > 1 && (
          <Text style={styles.note}>
            These items come from {groups.length} sellers, so this becomes {groups.length} orders. Items
            from each seller are sent separately, so they can arrive on different days.
          </Text>
        )}

        {groups.map((group, index) => {
          const state = states[index] ?? { kind: 'loading' };
          return (
            <View key={group.sellerKey} style={styles.group}>
              <Text style={styles.groupTitle} accessibilityRole="header">
                Sold by {group.sellerName}
              </Text>
              {group.lines.map((line) => (
                <Text key={line.sku.offerId} style={styles.groupLine}>
                  {line.sku.name} · {line.quantity} {line.sku.unit}
                </Text>
              ))}
              <Text style={state.kind === 'refused' ? styles.errorText : styles.muted}>{deliveryLine(state)}</Text>
              {state.kind === 'refused' && (
                <Pressable
                  style={styles.removeGroup}
                  onPress={() => removeLines(group.lines.map((line) => line.sku.offerId))}
                  disabled={isPlacing || heldSellers.includes(group.sellerKey)}
                  accessibilityRole="button"
                  accessibilityState={{ disabled: isPlacing || heldSellers.includes(group.sellerKey) }}
                  accessibilityLabel={`Remove the items sold by ${group.sellerName}`}
                >
                  <Text style={styles.removeGroupText}>Remove these items</Text>
                </Pressable>
              )}
            </View>
          );
        })}

        {heldElsewhere.map(([sellerKey, held]) => (
          <View key={sellerKey} style={styles.group}>
            <Text style={styles.groupTitle} accessibilityRole="header">
              Sold by {held.sellerName}
            </Text>
            <Text style={styles.groupLine}>{held.label}</Text>
            <Text style={styles.muted}>
              No longer available to order, but this is the order we didn’t hear back about: Place
              order checks it.
            </Text>
          </View>
        ))}

        <View style={styles.summary} accessibilityLiveRegion="polite">
          {summary.rows.map((row) => (
            <Row key={row.label} label={row.label} value={row.value} strong={row.isStrong} />
          ))}
          {summary.note !== null && (
            <Text style={summary.canPlace ? styles.muted : styles.errorText}>{summary.note}</Text>
          )}
        </View>

        <Pressable
          style={[styles.button, (isPlacing || !canPlace) && styles.buttonBusy]}
          onPress={() => void submit()}
          disabled={isPlacing || !canPlace}
          accessibilityRole="button"
          accessibilityState={{ disabled: isPlacing || !canPlace, busy: isPlacing }}
        >
          {isPlacing ? (
            <ActivityIndicator color={colors.onAction} />
          ) : (
            <Text style={styles.buttonText}>
              {orderCount > 1 ? `Place ${orderCount} orders` : 'Place order'}
            </Text>
          )}
        </Pressable>

        {/* Placing and paying are separate on purpose — see the order screen. */}
        <Text style={styles.muted}>No payment is taken yet. Paying is the next step.</Text>
      </ScrollView>
    </KeyboardSafeView>
  );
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
  page: { padding: 20, paddingBottom: 40, gap: 6, backgroundColor: colors.page },
  centre: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  label: {
    fontSize: 11,
    fontFamily: fonts.bold,
    color: colors.muted,
    textTransform: 'uppercase',
    marginTop: 14,
  },
  input: {
    backgroundColor: colors.surface,
    borderColor: colors.control,
    borderWidth: 1,
    borderRadius: radius.control,
    paddingHorizontal: 14,
    paddingVertical: 14,
    fontSize: 16, fontFamily: fonts.regular,
    color: colors.ink,
  },
  multiline: { minHeight: 88, textAlignVertical: 'top' },
  slot: {
    backgroundColor: colors.surface,
    borderColor: colors.control,
    borderWidth: 1,
    borderRadius: radius.card,
    padding: 14,
    marginTop: 6,
  },
  slotChosen: { borderColor: colors.ink, borderWidth: 2 },
  slotText: { fontSize: 13, fontFamily: fonts.bold, color: colors.ink },
  summary: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.card,
    padding: 14,
    gap: 8,
    marginTop: 20,
  },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  summaryLabel: { fontSize: 13, fontFamily: fonts.regular, color: colors.muted },
  summaryValue: { fontSize: 13, fontFamily: fonts.bold, color: colors.ink, flexShrink: 1, textAlign: 'right' },
  strong: { fontSize: 15, fontFamily: fonts.bold, color: colors.ink },
  muted: { fontSize: 11, fontFamily: fonts.regular, color: colors.muted },
  note: { fontSize: 13, fontFamily: fonts.regular, color: colors.body, marginTop: 20 },
  group: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.card,
    padding: 14,
    gap: 6,
    marginTop: 12,
  },
  groupTitle: { fontSize: 11, fontFamily: fonts.bold, color: colors.muted, textTransform: 'uppercase' },
  groupLine: { fontSize: 13, fontFamily: fonts.regular, color: colors.ink },
  removeGroup: { minHeight: minTouch, justifyContent: 'center', alignSelf: 'flex-start' },
  removeGroupText: { fontSize: 13, fontFamily: fonts.bold, color: colors.error },
  link: { fontSize: 13, fontFamily: fonts.bold, color: colors.ink },
  // Dimmed beside a note saying why: not colour alone.
  locked: { opacity: 0.5 },
  hold: {
    backgroundColor: colors.surface,
    borderColor: colors.control,
    borderWidth: 1,
    borderRadius: radius.card,
    padding: 14,
    gap: 6,
    marginTop: 12,
  },
  holdText: { fontSize: 13, fontFamily: fonts.bold, color: colors.ink },
  button: {
    backgroundColor: colors.action,
    borderRadius: radius.control,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 20,
  },
  buttonBusy: { opacity: 0.7 },
  buttonText: { color: colors.onAction, fontFamily: fonts.bold, fontSize: 14 },
  error: { backgroundColor: colors.errorPale, borderColor: colors.errorLine, borderWidth: 1, borderRadius: radius.card, padding: 14 },
  errorText: { color: colors.error, fontFamily: fonts.bold, fontSize: 13 },
});

/**
 * While materials take enquiries instead of orders (MATERIALS_ORDERING), the
 * checkout isn't reachable from anywhere in the app, and a deep link to it lands
 * on the Materials home rather than on a checkout that can't be finished.
 */
export default function CheckoutRoute() {
  return MATERIALS_ORDERING ? <Checkout /> : <Redirect href="/materials" />;
}
