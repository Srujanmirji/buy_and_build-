import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Order } from '@buybuild/contracts/types';
import { formatINR } from '@buybuild/utils/formatters';
import { sellerLabel } from '@/features/cart/cart';
import { Badge } from '@/features/ui/Badge';
import { Icon } from '@/features/ui/Icon';
import { formatShortDate } from '@/lib/dates';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { orderItemsLine, orderStatusLine, orderTone } from './orderDisplay';

/** One order in the list: where it is, what is in it, whose, and the total. It opens the order. */
export function OrderCard({ order }: { order: Order }) {
  const c = useColors();
  const placedOn = formatShortDate(order.placedAt);
  const status = orderStatusLine(order);
  const total = formatINR(order.totalPaise);
  // A basket from two sellers becomes two orders placed together: the seller
  // is what tells them apart.
  const seller = sellerLabel(order.sellerName);

  return (
    <Pressable
      style={({ pressed }) => [styles.card, { backgroundColor: c.page }, pressed && styles.pressed]}
      onPress={() => router.push(`/order/${order.orderCode}`)}
      accessibilityRole="button"
      accessibilityLabel={`Order ${order.orderCode} from ${seller}, ${status}, ${total}`}
    >
      <View style={styles.top}>
        <Badge label={status} tone={orderTone(order)} />
        {placedOn ? <Text style={[textStyles.note, { color: c.muted }]}>{placedOn}</Text> : null}
      </View>
      <View style={styles.row}>
        <View style={styles.words}>
          <Text style={[textStyles.rowTitle, { color: c.ink }]}>{orderItemsLine(order)}</Text>
          <Text style={[textStyles.note, { color: c.muted }]}>{seller}</Text>
          <Text style={[textStyles.note, { color: c.muted }]}>{order.orderCode}</Text>
        </View>
        <Text style={[textStyles.price, { color: c.ink }]}>{total}</Text>
        <Icon name="chevronRight" size={18} color={c.muted} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { marginTop: 10, padding: 14, gap: 10, borderRadius: radius.card, borderCurve: 'continuous' },
  // The status may wrap: a refund amount cut short reads as a different number.
  top: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  words: { flex: 1, gap: 1 },
  pressed: { opacity: 0.75 },
});
