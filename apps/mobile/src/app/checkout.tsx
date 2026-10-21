import { useState } from 'react';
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
import { PINCODE_NOT_SERVICEABLE, placeOrder } from '@/features/orders/orders.client';
import { ApiError } from '@/lib/api';
import { useCatalogue } from '@/features/catalogue/useCatalogue';
import { formatINR } from '@buybuild/utils/formatters';
import { useSession } from '@/lib/sessionContext';

/** The website's four, so an order placed on either reads the same in the console. */
const DELIVERY_SLOTS = [
  '60-Min Instant Express',
  'Today, 2 PM – 6 PM',
  'Tomorrow, 8 AM – 12 PM',
  'Tomorrow, 2 PM – 6 PM',
];

/**
 * Where the order is placed, and the last screen that shows this app's
 * arithmetic.
 *
 * The totals here are an estimate and say so: delivery depends on the pincode
 * and is quoted by the server, and some pincodes are not served at all. The
 * order that comes back carries the real numbers, and the next screen shows
 * those.
 */
export default function Checkout() {
  const { user } = useSession();
  const { lines, clear } = useCart();
  const { data } = useCatalogue();

  const totals = priceCart(lines, data ?? []);

  const [fullName, setFullName] = useState(user?.fullName ?? '');
  const [phone, setPhone] = useState(user?.phone.replace(/^\+91/, '') ?? '');
  const [pincode, setPincode] = useState('');
  const [address, setAddress] = useState('');
  const [slot, setSlot] = useState(DELIVERY_SLOTS[0] ?? '');
  const [error, setError] = useState('');
  const [isPlacing, setIsPlacing] = useState(false);

  const submit = async () => {
    if (fullName.trim().length < 2) return setError('Please enter the name for delivery.');
    if (!/^[6-9][0-9]{9}$/.test(phone)) return setError('Enter a 10-digit mobile number.');
    if (!/^[1-9][0-9]{5}$/.test(pincode)) return setError('Enter a 6-digit pincode.');
    if (address.trim().length < 10) return setError('Please enter the full delivery address.');

    setIsPlacing(true);
    setError('');

    try {
      const order = await placeOrder({
        // Ids and quantities only. Every amount is the server's to decide.
        items: totals.lines.map((line) => ({ offerId: line.sku.offerId, quantity: line.quantity })),
        deliveryName: fullName.trim(),
        deliveryPhone: phone,
        deliveryPincode: pincode,
        deliveryAddress: address.trim(),
        deliverySlot: slot,
      });

      // Cleared only once the server has the order. Clearing first loses the
      // basket on a failed request and leaves nothing to retry with.
      clear();
      router.replace(`/order/${order.orderCode}`);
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

      <View style={styles.summary}>
        <Row label="Subtotal" value={formatINR(totals.subtotalPaise)} />
        <Row label="GST" value={formatINR(totals.gstPaise)} />
        <Row label="Delivery" value="Quoted when you place the order" />
        <Row label="Estimated total" value={formatINR(totals.totalPaise)} strong />
        <Text style={styles.muted}>
          Delivery is priced per pincode, so the final total is the one on the next screen.
        </Text>
      </View>

      <Pressable
        style={[styles.button, isPlacing && styles.buttonBusy]}
        onPress={() => void submit()}
        disabled={isPlacing}
        accessibilityRole="button"
      >
        {isPlacing ? (
          <ActivityIndicator color="#fff" />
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
  page: { padding: 20, paddingBottom: 40, gap: 6, backgroundColor: '#f8fafc' },
  centre: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  label: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748b',
    textTransform: 'uppercase',
    marginTop: 14,
  },
  input: {
    backgroundColor: '#fff',
    borderColor: '#cbd5e1',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 14,
    fontSize: 16,
    color: '#0f172a',
  },
  multiline: { minHeight: 88, textAlignVertical: 'top' },
  slot: {
    backgroundColor: '#fff',
    borderColor: '#cbd5e1',
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    marginTop: 6,
  },
  slotChosen: { borderColor: '#0f172a', borderWidth: 2 },
  slotText: { fontSize: 13, fontWeight: '700', color: '#0f172a' },
  summary: {
    backgroundColor: '#fff',
    borderColor: '#e2e8f0',
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    gap: 8,
    marginTop: 20,
  },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  summaryLabel: { fontSize: 13, color: '#64748b' },
  summaryValue: { fontSize: 13, fontWeight: '700', color: '#0f172a', flexShrink: 1, textAlign: 'right' },
  strong: { fontSize: 15, fontWeight: '800', color: '#0f172a' },
  muted: { fontSize: 11, color: '#64748b' },
  button: {
    backgroundColor: '#0f172a',
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 20,
  },
  buttonBusy: { opacity: 0.7 },
  buttonText: { color: '#fff', fontWeight: '800', fontSize: 14 },
  error: { backgroundColor: '#fff1f2', borderColor: '#fecdd3', borderWidth: 1, borderRadius: 12, padding: 14 },
  errorText: { color: '#9f1239', fontWeight: '700', fontSize: 13 },
});
