import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Stack, router } from 'expo-router';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { priceCart } from '@/features/cart/cart';
import { useCart } from '@/features/cart/cartStore';
import { checkoutDefaults } from '@/features/orders/idempotency';
import { PINCODE_NOT_SERVICEABLE, placeOrder, quoteOrder } from '@/features/orders/orders.client';
import { checkoutSummary, quoteStateOf } from '@/features/orders/quote';
import { ApiError } from '@/lib/api';
import { useCatalogue } from '@/features/catalogue/useCatalogue';
import { usePush } from '@/features/notifications/PushProvider';
import { useSession } from '@/lib/sessionContext';
import { colors, fonts, radius } from '@/lib/theme';

/** The website's four, so an order placed on either reads the same in the console. */
const DELIVERY_SLOTS = [
  '60-Min Instant Express',
  'Today, 2 PM – 6 PM',
  'Tomorrow, 8 AM – 12 PM',
  'Tomorrow, 2 PM – 6 PM',
];

const PINCODE = /^[1-9][0-9]{5}$/;

/**
 * Where the order is placed.
 *
 * Once a pincode is entered, the server quotes the basket as one order, from
 * the same code that prices it, so the total here is the one charged. Until
 * then, or if the quote can't be had, the summary says delivery is still to
 * come; placing the order prices it on the server either way.
 */
export default function Checkout() {
  const { user } = useSession();
  const { lines, clear, checkoutKey, lastAttempt } = useCart();
  const { offer: offerPush } = usePush();
  const { data, isPending: isCatalogueLoading } = useCatalogue();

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

  const items = totals.lines.map((line) => ({ offerId: line.sku.offerId, quantity: line.quantity }));
  const isPincodeValid = PINCODE.test(pincode);
  const canQuote = isPincodeValid && items.length > 0 && user != null;
  // Keyed on the pincode and the basket, so an answer for an old one is never shown for a new one.
  const quote = useQuery({
    queryKey: ['order-quote', pincode, items],
    queryFn: () => quoteOrder({ items, deliveryPincode: pincode }),
    enabled: canQuote,
    retry: false,
  });
  const summary = checkoutSummary(
    quoteStateOf({
      isPincodeValid,
      isSignedIn: user != null,
      itemCount: items.length,
      isCatalogueLoading,
      data: quote.data,
      error: quote.error,
    }),
    totals,
  );

  const submit = async () => {
    if (fullName.trim().length < 2) return setError('Please enter the name for delivery.');
    if (!/^[6-9][0-9]{9}$/.test(phone)) return setError('Enter a 10-digit mobile number.');
    if (!PINCODE.test(pincode)) return setError('Enter a 6-digit pincode.');
    if (address.trim().length < 10) return setError('Please enter the full delivery address.');

    setIsPlacing(true);
    setError('');

    try {
      const request = {
        // Ids and quantities only. Every amount is the server's to decide.
        items,
        deliveryName: fullName.trim(),
        deliveryPhone: phone,
        deliveryPincode: pincode,
        deliveryAddress: address.trim(),
        deliverySlot: slot,
      };
      // The same request retried after a dropped connection reuses its key and
      // gets the order already placed back, instead of placing a second one.
      const order = await placeOrder(request, checkoutKey(request));

      // Cleared only once the server has the order. Clearing first loses the
      // basket on a failed request and leaves nothing to retry with.
      clear();
      router.dismissTo(`/order/${order.orderCode}`);
      // A first order is the moment to ask about push (N4); not again after.
      offerPush();
    } catch (cause) {
      // A pincode nobody delivers to is not a fault, it is an answer — and it
      // is about one field, so it should not read like the order failed.
      setError(
        cause instanceof ApiError && cause.code === PINCODE_NOT_SERVICEABLE
          ? `${cause.message} Try a different pincode.`
          : cause instanceof Error
            ? cause.message
            : 'Could not place your order.',
      );
    } finally {
      setIsPlacing(false);
    }
  };

  if (lines.length === 0) {
    return (
      <View style={styles.centre}>
        <Stack.Screen options={{ headerShown: true, title: 'Checkout' }} />
        <Text style={styles.muted}>There is nothing to check out.</Text>
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ headerShown: true, title: 'Checkout' }} />

      {error !== '' && (
        <View style={styles.error} accessibilityRole="alert">
          <Text style={styles.errorText}>{error}</Text>
        </View>
      )}

      <Text style={styles.label}>Name for delivery</Text>
      <TextInput
        style={styles.input}
        value={fullName}
        onChangeText={setFullName}
        placeholder="Full name"
        autoComplete="name"
        editable={!isPlacing}
      />

      <Text style={styles.label}>Mobile number</Text>
      <TextInput
        style={styles.input}
        value={phone}
        onChangeText={(text) => setPhone(text.replace(/\D/g, '').slice(0, 10))}
        placeholder="98450 12345"
        keyboardType="number-pad"
        maxLength={10}
        editable={!isPlacing}
      />

      <Text style={styles.label}>Pincode</Text>
      <TextInput
        style={styles.input}
        value={pincode}
        onChangeText={(text) => setPincode(text.replace(/\D/g, '').slice(0, 6))}
        placeholder="580020"
        keyboardType="number-pad"
        maxLength={6}
        editable={!isPlacing}
      />

      <Text style={styles.label}>Delivery address</Text>
      <TextInput
        style={[styles.input, styles.multiline]}
        value={address}
        onChangeText={setAddress}
        placeholder="House or plot, street, area, landmark"
        multiline
        numberOfLines={3}
        editable={!isPlacing}
      />

      <Text style={styles.label}>Delivery slot</Text>
      {DELIVERY_SLOTS.map((option) => (
        <Pressable
          key={option}
          style={[styles.slot, option === slot && styles.slotChosen]}
          onPress={() => setSlot(option)}
          accessibilityRole="radio"
          accessibilityState={{ selected: option === slot }}
        >
          <Text style={styles.slotText}>{option}</Text>
        </Pressable>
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
        style={[styles.button, (isPlacing || !summary.canPlace) && styles.buttonBusy]}
        onPress={() => void submit()}
        disabled={isPlacing || !summary.canPlace}
        accessibilityRole="button"
        accessibilityState={{ disabled: isPlacing || !summary.canPlace, busy: isPlacing }}
      >
        {isPlacing ? (
          <ActivityIndicator color={colors.onAction} />
        ) : (
          <Text style={styles.buttonText}>Place order</Text>
        )}
      </Pressable>

      {/* Placing and paying are separate on purpose — see the order screen. */}
      <Text style={styles.muted}>No payment is taken yet. Paying is the next step.</Text>
    </ScrollView>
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
