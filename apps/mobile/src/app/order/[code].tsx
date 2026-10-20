import { useQuery } from '@tanstack/react-query';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { getOrder } from '@/features/orders/orders.client';
import { formatINR } from '@buybuild/utils/formatters';

const PAYMENT_WORDING: Record<string, string> = {
  unpaid: 'Not paid yet',
  pending: 'Payment in progress',
  paid: 'Paid',
  failed: 'Payment failed',
  refunded: 'Refunded',
};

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
export default function OrderDetail() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const { data: order, error, isPending } = useQuery({
    queryKey: ['order', code],
    queryFn: () => getOrder(code),
  });

  if (isPending) {
    return (
      <View style={styles.centre}>
        <Stack.Screen options={{ headerShown: true, title: 'Order' }} />
        <ActivityIndicator />
      </View>
    );
  }

  if (error || !order) {
    return (
      <View style={styles.centre}>
        <Stack.Screen options={{ headerShown: true, title: 'Order' }} />
        <Text style={styles.errorText}>{error ? error.message : 'That order does not exist.'}</Text>
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <Stack.Screen options={{ headerShown: true, title: order.orderCode }} />

      <Text style={styles.title}>Order placed</Text>
      <Text style={styles.muted}>
        {order.orderCode} · {order.status} · {PAYMENT_WORDING[order.paymentStatus] ?? order.paymentStatus}
      </Text>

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
      */}
      {order.paymentStatus === 'unpaid' && (
        <Text style={styles.muted}>Paying from the app arrives with task 3.5.</Text>
      )}

      <Pressable onPress={() => router.replace('/')} accessibilityRole="button">
        <Text style={styles.link}>Back to materials</Text>
      </Pressable>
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
  title: { fontSize: 26, fontWeight: '800', color: '#0f172a' },
  muted: { fontSize: 12, color: '#64748b' },
  card: {
    backgroundColor: '#fff',
    borderColor: '#e2e8f0',
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    gap: 10,
    marginTop: 14,
  },
  cardTitle: { fontSize: 11, fontWeight: '800', color: '#64748b', textTransform: 'uppercase' },
  cardBody: { fontSize: 13, color: '#334155', lineHeight: 20 },
  item: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  itemBody: { flex: 1, gap: 2 },
  itemName: { fontSize: 14, fontWeight: '700', color: '#0f172a' },
  itemTotal: { fontSize: 14, fontWeight: '800', color: '#0f172a' },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  summaryLabel: { fontSize: 13, color: '#64748b' },
  summaryValue: { fontSize: 13, fontWeight: '700', color: '#0f172a' },
  strong: { fontSize: 16, fontWeight: '800', color: '#0f172a' },
  link: { color: '#475569', fontWeight: '700', fontSize: 13, textAlign: 'center', paddingVertical: 16 },
  errorText: { color: '#9f1239', fontWeight: '700', fontSize: 13, textAlign: 'center' },
});
