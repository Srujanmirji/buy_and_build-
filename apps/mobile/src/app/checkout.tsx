import { useEffect, useRef, useState } from 'react';
import { useQueries, useQueryClient } from '@tanstack/react-query';
import { Redirect, Stack, router } from 'expo-router';
import { AccessibilityInfo, ScrollView, StyleSheet, Text, View } from 'react-native';
import { priceCart } from '@/features/cart/cart';
import { useCart } from '@/features/cart/cartStore';
import {
  checkHeld,
  HeldCartChangedError,
  heldFirst,
  isOrderingClosed,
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
import { manyOf } from '@/features/marketplace/productWords';
import { Bill } from '@/features/orders/Bill';
import { TintCard } from '@/features/catalogue/TintCard';
import { RadioList } from '@/features/reveals/CardParts';
import { Button } from '@/features/ui/Button';
import { ConfirmSheet } from '@/features/ui/ConfirmSheet';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { ScreenState } from '@/features/ui/ScreenState';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { StepProgress } from '@/features/ui/StepProgress';
import { StickyAction } from '@/features/ui/StickyAction';
import { TextField } from '@/features/ui/TextField';
import { usePush } from '@/features/notifications/PushProvider';
import { within } from '@/features/notifications/push';
import { useSession } from '@/lib/sessionContext';
import { pageEdge, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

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
/** The same, once ordering has closed: pressing Place order can't place anything now. */
const HOLD_NOTE_CLOSED =
  'We didn’t hear back about this order, and online ordering has closed since. Look in Orders to see if it was placed.';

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
  const c = useColors();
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
  const [isStartingOver, setStartingOver] = useState(false);
  // The last press was refused because online ordering has closed.
  const [hasClosed, setHasClosed] = useState(false);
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
    setHasClosed(false);
    const fail = (message: string, more = '') => {
      setError(message);
      // The message is at the top and the button at the bottom: bring it into
      // view, and say it, since VoiceOver has no live regions.
      page.current?.scrollTo({ y: 0, animated: true });
      AccessibilityInfo.announceForAccessibility(`${message} ${more}`.trim());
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
      const sellers: (SellerRequest & { label: string; orderable: string[] })[] = heldFirst(
        [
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
        ],
        attempts(),
      );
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
        setHasClosed(isOrderingClosed(cause));
        const next = pendingAfterFailure(attempts(), result.failed.seller.sellerKey, mintedFor, cause);
        setAttempts(next);
        setHeldSellers(Object.keys(next));
        const isHeld = Object.keys(next).length > 0;
        // The note sends them to Orders, which may be open behind and out of date.
        if (isHeld) void queryClient.invalidateQueries({ queryKey: ['my-orders'] });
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
          isHeld && isOrderingClosed(cause) ? HOLD_NOTE_CLOSED : '',
        );
        return;
      }
      // Nothing placed is never a success: the cart stays as it is.
      if (placed.length === 0) return;

      clear();
      const [only] = placed;
      // One order opens it, with Pay; several open Orders, where each is paid.
      router.dismissTo(placed.length === 1 && only ? `/order/${only.orderCode}?placed=1` : '/orders');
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

  if (lines.length === 0 && heldSellers.length === 0) {
    return (
      <View style={styles.screen}>
        <Stack.Screen options={{ title: 'Checkout', headerShown: false }} />
        <ScreenHeader leading="back" isPinned title="Checkout" />
        {placedSoFar.length > 0 ? (
          // The rest was taken out after a failure partway: what did go through
          // must still be findable from here.
          <ScreenState
            kind="empty"
            icon="receipt"
            title={placedSoFar.length === 1 ? 'Your order is placed' : 'Your orders are placed'}
            message={`Placed: ${placedSoFar.map((order) => order.orderCode).join(', ')}. Nothing else is left to check out.`}
            action={{ label: 'See your orders', onPress: () => router.dismissTo('/orders') }}
          />
        ) : (
          <ScreenState kind="empty" icon="lorry" title="Nothing to check out" message="Your basket is empty." />
        )}
      </View>
    );
  }

  const isFormOff = isPlacing || isDeliveryLocked;
  const total = summary.rows.find((row) => row.isStrong);

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title: 'Checkout', headerShown: false }} />
      <ScreenHeader leading="back" isPinned title="Where and when?" below={<StepProgress step={2} total={3} name="Then you pay" />} />
      <ScrollView
        ref={page}
        contentContainerStyle={styles.page}
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
      >
        {error !== '' ? (
          <View style={styles.gap} accessibilityRole="alert">
            <TintCard icon="warning" title={error} />
          </View>
        ) : null}

        {heldSellers.length > 0 && !isPlacing ? (
          <View style={styles.gap} accessibilityLiveRegion="polite">
            <TintCard icon="info" title="Is this order placed?" detail={hasClosed ? HOLD_NOTE_CLOSED : HOLD_NOTE}>
              <Button
                label="Start over"
                variant="secondary"
                size="small"
                onPress={() => setStartingOver(true)}
                accessibilityHint="Asks before dropping the order we didn’t hear back about"
              />
            </TintCard>
          </View>
        ) : null}
        {isDeliveryLocked && heldSellers.length === 0 ? (
          <Text style={[textStyles.note, styles.gap, { color: c.ink }]}>
            Used for the orders already placed. To deliver somewhere else, cancel them from your orders and start again.
          </Text>
        ) : null}

        <View style={styles.section}>
          <SectionTitle title="Where should it come?" />
          <TextField
            label="Pincode"
            value={pincode}
            onChangeText={(text) => setPincode(text.replace(/\D/g, '').slice(0, 6))}
            placeholder="6 numbers"
            keyboardType="number-pad"
            maxLength={6}
            editable={!isFormOff}
          />
          <TextField
            label="Address"
            value={address}
            onChangeText={setAddress}
            placeholder="House or plot, street, area, landmark"
            multiline
            multilineHeight={88}
            editable={!isFormOff}
          />
        </View>

        <View style={styles.section}>
          <SectionTitle title="Who will be there?" note="For the delivery" />
          <TextField label="Name" value={fullName} onChangeText={setFullName} placeholder="Full name" autoComplete="name" editable={!isFormOff} />
          <TextField
            label="Mobile number"
            prefix="+91"
            value={phone}
            onChangeText={(text) => setPhone(text.replace(/\D/g, '').slice(0, 10))}
            placeholder="98450 12345"
            keyboardType="number-pad"
            maxLength={10}
            editable={!isFormOff}
          />
        </View>

        <View style={styles.section}>
          <SectionTitle title="When should it come?" />
          <OverlapCard>
            <RadioList
              isRuled
              question="Delivery slot"
              options={DELIVERY_SLOTS.map((option) => ({ id: option, label: option, isDisabled: isFormOff }))}
              selected={slot}
              onSelect={setSlot}
            />
          </OverlapCard>
        </View>

        {groups.length > 1 ? (
          <View style={styles.section}>
            <TintCard
              icon="lorry"
              title={`${groups.length} shops, ${groups.length} orders`}
              detail="Each shop sends its own items, so they can come on different days."
            />
          </View>
        ) : null}

        {groups.map((group, index) => {
          const state = states[index] ?? { kind: 'loading' };
          return (
            <OverlapCard key={group.sellerKey}>
              <SectionTitle title={group.sellerName} variant="heading" />
              {group.lines.map((line) => (
                <Text key={line.sku.offerId} style={[textStyles.body, { color: c.ink }]}>
                  {`${line.sku.name}, ${line.quantity} ${line.quantity === 1 ? line.sku.unit : manyOf(line.sku.unit)}`}
                </Text>
              ))}
              <Text style={[textStyles.note, styles.delivery, { color: state.kind === 'refused' ? c.danger : c.muted }]}>
                {deliveryLine(state)}
              </Text>
              {state.kind === 'refused' ? (
                <View style={styles.delivery}>
                  <Button
                    label="Remove these items"
                    variant="secondary"
                    size="small"
                    onPress={() => removeLines(group.lines.map((line) => line.sku.offerId))}
                    disabled={isPlacing || heldSellers.includes(group.sellerKey)}
                    accessibilityLabel={`Remove the items sold by ${group.sellerName}`}
                  />
                </View>
              ) : null}
            </OverlapCard>
          );
        })}

        {heldElsewhere.map(([sellerKey, held]) => (
          <OverlapCard key={sellerKey}>
            <SectionTitle title={held.sellerName} variant="heading" />
            <Text style={[textStyles.body, { color: c.ink }]}>{held.label}</Text>
            <Text style={[textStyles.note, styles.delivery, { color: c.muted }]}>
              {hasClosed
                ? 'This is the order we didn’t hear back about.'
                : 'No longer available to order, but this is the order we didn’t hear back about: Place order checks it.'}
            </Text>
          </OverlapCard>
        ))}

        <View accessibilityLiveRegion="polite">
          <Bill title="Your bill" rows={summary.rows}>
            {summary.note === null ? null : (
              <Text style={[textStyles.note, { color: summary.canPlace ? c.muted : c.danger }]}>{summary.note}</Text>
            )}
          </Bill>
        </View>
        {/* Placing and paying are separate on purpose — see the order screen. */}
        <Text style={[textStyles.note, styles.gap, { color: c.muted }]}>No payment is taken yet. Paying is the next step.</Text>
      </ScrollView>

      <StickyAction price={total?.value} note={total?.label}>
        <Button
          label={orderCount > 1 ? `Place ${orderCount} orders` : 'Place order'}
          onPress={() => void submit()}
          disabled={!canPlace}
          isLoading={isPlacing}
        />
      </StickyAction>

      <ConfirmSheet
        isVisible={isStartingOver}
        title="Start a new order?"
        message="This order may already be placed. Starting over could place a second one, so check your orders first."
        confirmLabel="Start over"
        isDestructive
        onClose={() => setStartingOver(false)}
        onConfirm={() => {
          startOver();
          setError('');
          setStartingOver(false);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  page: { paddingHorizontal: pageEdge, paddingBottom: 24 },
  gap: { marginTop: 12 },
  section: { marginTop: 20, gap: 12 },
  delivery: { marginTop: 8 },
});

/**
 * While materials take enquiries instead of orders (MATERIALS_ORDERING), the
 * checkout isn't reachable from anywhere in the app, and a deep link to it lands
 * on the Materials home rather than on a checkout that can't be finished.
 */
export default function CheckoutRoute() {
  return MATERIALS_ORDERING ? <Checkout /> : <Redirect href="/materials" />;
}
