import { useMemo } from 'react';
import { Stack, router } from 'expo-router';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import type { Order } from '@buybuild/contracts/types';
import { newestFirst, orderItemsLine, orderStatusLine } from '@/features/orders/orderDisplay';
import { useMyOrders } from '@/features/orders/useMyOrders';
import { formatShortDate } from '@/lib/dates';
import { formatINR } from '@buybuild/utils/formatters';
import { useSession } from '@/lib/sessionContext';

/**
 * Every order this account has placed.
 *
 * Before this, an order existed in the app for exactly as long as its
 * confirmation screen stayed open. Leave it, and the only way back was to
 * remember the order code.
 *
 * Signed out never reaches here — the route guard sends you to sign in.
 */
export default function Orders() {
  const { user } = useSession();
  const { data, error, isPending, refetch, isRefetching } = useMyOrders(user?.id ?? null);
  const orders = useMemo(() => (data ? newestFirst(data) : []), [data]);

  return (
    <FlatList
      data={orders}
      keyExtractor={(order) => order.orderCode}
      contentContainerStyle={styles.page}
      refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} />}
      ListHeaderComponent={<Stack.Screen options={{ headerShown: true, title: 'Your orders' }} />}
      ListEmptyComponent={
        isPending ? (
          <ActivityIndicator style={styles.state} />
        ) : error ? (
          <View style={styles.state}>
            <Text style={styles.errorText}>{error.message}</Text>
            <Pressable onPress={() => void refetch()} style={styles.button} accessibilityRole="button">
              <Text style={styles.buttonText}>Try again</Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.state}>
            <Text style={styles.emptyTitle}>No orders yet.</Text>
            <Text style={styles.muted}>Orders you place appear here, newest first.</Text>
            <Pressable onPress={() => router.push('/')} style={styles.button} accessibilityRole="button">
              <Text style={styles.buttonText}>Browse materials</Text>
            </Pressable>
          </View>
        )
      }
      renderItem={({ item }) => <OrderRow order={item} />}
    />
  );
}

function OrderRow({ order }: { order: Order }) {
  const placedOn = formatShortDate(order.placedAt);
  const status = orderStatusLine(order);
  const total = formatINR(order.totalPaise);

  return (
    <Pressable
      style={styles.card}
      onPress={() => router.push(`/order/${order.orderCode}`)}
      accessibilityRole="button"
      accessibilityLabel={`Order ${order.orderCode}, ${status}, ${total}`}
    >
      <View style={styles.topRow}>
        <Text style={styles.code}>{order.orderCode}</Text>
        <Text style={styles.total}>{total}</Text>
      </View>
      <Text style={styles.items} numberOfLines={1}>
        {orderItemsLine(order)}
      </Text>
      <View style={styles.topRow}>
        <Text
          style={[styles.status, order.status === 'cancelled' && styles.statusMuted]}
          numberOfLines={1}
        >
          {status}
        </Text>
        {placedOn ? <Text style={styles.date}>{placedOn}</Text> : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, paddingBottom: 40, gap: 12, backgroundColor: '#f8fafc', flexGrow: 1 },
  card: {
    backgroundColor: '#fff',
    borderColor: '#e2e8f0',
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    gap: 6,
  },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  code: { fontSize: 13, fontWeight: '800', color: '#0f172a' },
  total: { fontSize: 15, fontWeight: '800', color: '#0f172a' },
  items: { fontSize: 14, color: '#334155' },
  status: { fontSize: 12, fontWeight: '700', color: '#0f172a', flexShrink: 1 },
  statusMuted: { color: '#94a3b8' },
  date: { fontSize: 12, color: '#64748b' },
  state: { alignItems: 'center', gap: 10, paddingVertical: 48 },
  emptyTitle: { fontSize: 15, fontWeight: '700', color: '#0f172a' },
  muted: { fontSize: 12, color: '#64748b', textAlign: 'center' },
  errorText: { color: '#9f1239', fontWeight: '700', fontSize: 13, textAlign: 'center' },
  button: {
    minHeight: 44,
    paddingHorizontal: 20,
    justifyContent: 'center',
    borderRadius: 10,
    backgroundColor: '#0f172a',
  },
  buttonText: { color: '#fff', fontWeight: '800', fontSize: 13 },
});
