import { StyleSheet, Text, View } from 'react-native';
import type { Order } from '@buybuild/contracts/types';
import { Icon, type IconName } from '@/features/ui/Icon';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { formatShortDate } from '@/lib/dates';
import { displayMaxScale, radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { ORDER_STATUS, orderSteps, paymentLine, spokenDigits } from './orderDisplay';

const DELIVERY_CODE_ADVICE =
  "Read this to the driver when your materials arrive. Don't share it before then.";

const STATUS_ICONS: Record<Order['status'], IconName> = {
  placed: 'receipt',
  confirmed: 'shop',
  dispatched: 'lorry',
  delivered: 'check',
  cancelled: 'close',
};

/** Where the order is and its payment: orange while it is on the way, green once it is there. */
export function OrderStatus({ order }: { order: Order }) {
  const c = useColors();
  const ground = { placed: c.tint, confirmed: c.tint, dispatched: c.action, delivered: c.goodPale, cancelled: c.raised }[order.status];
  const ink = order.status === 'dispatched' ? c.onAction : c.ink;
  return (
    <View style={[styles.status, { backgroundColor: ground }]}>
      <View style={styles.grow}>
        <Text style={[textStyles.display, { color: ink }]} maxFontSizeMultiplier={displayMaxScale} accessibilityRole="header">
          {ORDER_STATUS[order.status]}
        </Text>
        <Text style={[textStyles.rowTitle, { color: ink }]}>{paymentLine(order)}</Text>
      </View>
      <View style={[styles.circle, { backgroundColor: c.page }]}>
        <Icon name={STATUS_ICONS[order.status]} size={32} color={c.ink} />
      </View>
    </View>
  );
}

/**
 * No order can be delivered without these digits. One element for the screen
 * reader, the digits spelt out, so it never reads "four hundred eighty-two
 * thousand".
 */
export function DeliveryCode({ code }: { code: string }) {
  const c = useColors();
  return (
    <OverlapCard>
      <View accessible accessibilityLabel={`Delivery code: ${spokenDigits(code)}. ${DELIVERY_CODE_ADVICE}`}>
        <View style={styles.codeTop}>
          <View style={styles.grow}>
            <Text style={[textStyles.rowTitle, { color: c.ink }]}>Your delivery code</Text>
            <Text style={[textStyles.note, { color: c.muted }]}>{DELIVERY_CODE_ADVICE}</Text>
          </View>
          <Icon name="key" size={22} color={c.ink} />
        </View>
        <View style={styles.digits}>
          {code.split('').map((digit, index) => (
            <View key={index} style={[styles.digit, { backgroundColor: c.tint }]}>
              <Text style={[textStyles.title, { color: c.ink }]} maxFontSizeMultiplier={displayMaxScale}>
                {digit}
              </Text>
            </View>
          ))}
        </View>
      </View>
    </OverlapCard>
  );
}

/** The steps an order goes through, ticked as far as it has come. A cancelled one has none. */
export function OrderProgress({ order }: { order: Order }) {
  const c = useColors();
  const steps = orderSteps(order);
  if (steps.length === 0) return null;
  return (
    <View style={styles.section}>
      <SectionTitle title="So far" />
      <OverlapCard>
        {steps.map(({ title, at, isDone }, index) => {
          const day = formatShortDate(at);
          return (
            <View key={title} style={styles.step} accessible accessibilityLabel={[title, day, isDone ? 'done' : 'not yet'].filter(Boolean).join(', ')}>
              <View style={styles.rail}>
                <View style={[styles.dot, { backgroundColor: isDone ? c.action : c.raised }]}>
                  {isDone ? <Icon name="check" size={16} color={c.onAction} /> : null}
                </View>
                {index < steps.length - 1 ? (
                  <View style={[styles.line, { backgroundColor: steps[index + 1]?.isDone ? c.action : c.raised }]} />
                ) : null}
              </View>
              <View style={styles.stepWords}>
                <Text style={[textStyles.rowTitle, { color: isDone ? c.ink : c.muted }]}>{title}</Text>
                {day ? <Text style={[textStyles.note, { color: c.muted }]}>{day}</Text> : null}
              </View>
            </View>
          );
        })}
      </OverlapCard>
    </View>
  );
}

const styles = StyleSheet.create({
  status: { marginTop: 12, padding: 18, flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: radius.card, borderCurve: 'continuous' },
  grow: { flex: 1, gap: 2 },
  circle: { width: 64, height: 64, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  codeTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  digits: { marginTop: 12, flexDirection: 'row', gap: 6 },
  digit: { flex: 1, minHeight: 54, alignItems: 'center', justifyContent: 'center', borderRadius: radius.control, borderCurve: 'continuous' },
  section: { marginTop: 20 },
  step: { flexDirection: 'row', gap: 12 },
  rail: { alignItems: 'center' },
  dot: { width: 28, height: 28, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  line: { flexGrow: 1, width: 3, minHeight: 18 },
  stepWords: { flex: 1, minHeight: 50, paddingTop: 3 },
});
