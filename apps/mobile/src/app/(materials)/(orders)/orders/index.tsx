import { useMemo } from 'react';
import { Redirect, Stack, router } from 'expo-router';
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
import { sellerLabel } from '@/features/cart/cart';
import { MATERIALS_ORDERING } from '@/features/marketplace/materialsOrdering';
import { PAGE_END, useTabBarSpace } from '@/features/navigation/tabBarSpace';
import { newestFirst, orderItemsLine, orderStatusLine } from '@/features/orders/orderDisplay';
import { useMyOrders } from '@/features/orders/useMyOrders';
import { formatShortDate } from '@/lib/dates';
import { formatINR } from '@buybuild/utils/formatters';
import { useSession } from '@/lib/sessionContext';
import { colors, fonts, radius, refreshColors } from '@/lib/theme';

/**
 * Every order this account has placed.
 *
 * Before this, an order existed in the app for exactly as long as its
 * confirmation screen stayed open. Leave it, and the only way back was to
 * remember the order code.
 *
 * Signed out never reaches here — the route guard sends you to sign in.
 */
function Orders() {
  const tabSpace = useTabBarSpace();
  const { user } = useSession();
  const { data, error, isPending, refetch, isRefetching } = useMyOrders(user?.id ?? null);
  const orders = useMemo(() => (data ? newestFirst(data) : []), [data]);

  return (
    <FlatList
      keyboardShouldPersistTaps="handled"
      data={orders}
      keyExtractor={(order) => order.orderCode}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={[styles.page, { paddingBottom: PAGE_END + tabSpace }]}
      refreshControl={<RefreshControl {...refreshColors} refreshing={isRefetching} onRefresh={() => void refetch()} />}
      ListHeaderComponent={<Stack.Screen options={{ headerShown: true, title: 'Your orders' }} />}
      ListEmptyComponent={
        isPending ? (
          <ActivityIndicator color={colors.muted} style={styles.state} />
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
            <Pressable onPress={() => router.push('/materials')} style={styles.button} accessibilityRole="button">
              <Text style={styles.buttonText}>Browse materials</Text>
            </Pressable>
          </View>
        )
      }
      renderItem={({ item }) => <OrderRow order={item} />}
    />
  );
}

/**
 * While materials take enquiries instead of orders (MATERIALS_ORDERING), a
 * link to this screen goes to Materials, as the cart and checkout do.
 */
export default function OrdersScreen() {
  return MATERIALS_ORDERING ? <Orders /> : <Redirect href="/materials" />;
}

function OrderRow({ order }: { order: Order }) {
  const placedOn = formatShortDate(order.placedAt);
  const status = orderStatusLine(order);
  const total = formatINR(order.totalPaise);
  // A basket from two sellers becomes two orders placed together: the seller
  // is what tells them apart.
  const seller = sellerLabel(order.sellerName);

  return (
    <Pressable
      style={styles.card}
      onPress={() => router.push(`/order/${order.orderCode}`)}
      accessibilityRole="button"
      accessibilityLabel={`Order ${order.orderCode} from ${seller}, ${status}, ${total}`}
    >
      <View style={styles.topRow}>
        <Text style={styles.code}>{order.orderCode}</Text>
        <Text style={styles.total}>{total}</Text>
      </View>
      <Text style={styles.items} numberOfLines={1}>
        {orderItemsLine(order)}
      </Text>
      <Text style={styles.seller} numberOfLines={1}>
        Sold by {seller}
      </Text>
      <View style={styles.statusRow}>
        {/* Two lines, not one: a refund amount cut short reads as a different number. */}
        <Text
          style={[styles.status, order.status === 'cancelled' && styles.statusMuted]}
          numberOfLines={2}
        >
          {status}
        </Text>
        {placedOn ? <Text style={styles.date}>{placedOn}</Text> : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, gap: 12, backgroundColor: colors.page, flexGrow: 1 },
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: radius.card,
    padding: 14,
    gap: 6,
  },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  // The status may wrap to a second line; the date stays level with its first.
  statusRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 },
  code: { fontSize: 13, fontFamily: fonts.bold, color: colors.ink },
  total: { fontSize: 15, fontFamily: fonts.bold, color: colors.ink },
  items: { fontSize: 14, fontFamily: fonts.regular, color: colors.ink },
  seller: { fontSize: 12, fontFamily: fonts.regular, color: colors.muted },
  status: { fontSize: 12, fontFamily: fonts.bold, color: colors.ink, flexShrink: 1 },
  statusMuted: { color: colors.muted },
  date: { fontSize: 12, fontFamily: fonts.regular, color: colors.muted },
  state: { alignItems: 'center', gap: 10, paddingVertical: 48 },
  emptyTitle: { fontSize: 15, fontFamily: fonts.bold, color: colors.ink },
  muted: { fontSize: 12, fontFamily: fonts.regular, color: colors.muted, textAlign: 'center' },
  errorText: { color: colors.danger, fontFamily: fonts.bold, fontSize: 13, textAlign: 'center' },
  button: {
    minHeight: 44,
    paddingHorizontal: 20,
    justifyContent: 'center',
    borderRadius: radius.control,
    backgroundColor: colors.action,
  },
  buttonText: { color: colors.onAction, fontFamily: fonts.bold, fontSize: 13 },
});
