import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { hasPieces } from '@/features/account/layoutRules';
import { useContactReveals } from '@/features/reveals/useReveals';
import { Button } from '@/features/ui/Button';
import { Icon } from '@/features/ui/Icon';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { dayMonth } from '@/lib/dayWords';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

/** How many owner numbers this month still gives, and when they come back. Nothing until the server has said. */
export function NumbersLeft({ userId }: { userId: string | null }) {
  const c = useColors();
  const { data } = useContactReveals(userId);
  if (!data || data.monthlyQuota <= 0) return null;
  const { monthlyQuota: quota, resetsAt } = data;
  const left = Math.max(0, Math.min(data.revealsRemaining, quota));
  return (
    <OverlapCard padding={16}>
      <Text style={[textStyles.rowTitle, { color: c.ink }]}>Owner numbers this month</Text>
      <Text style={[textStyles.title, styles.count, { color: c.ink }]}>{`${left} of ${quota} left`}</Text>
      {hasPieces(quota) ? (
        <View style={styles.pieces} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {Array.from({ length: quota }, (_, index) => (
            <View key={index} style={[styles.piece, { backgroundColor: index < left ? c.tint : c.raised }]}>
              <Icon name="phone" color={c.ink} />
            </View>
          ))}
        </View>
      ) : (
        <View style={[styles.track, { backgroundColor: c.tint }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <View style={[styles.bar, { backgroundColor: c.action, width: `${(left / quota) * 100}%` }]} />
        </View>
      )}
      {resetsAt ? (
        <Text style={[textStyles.note, styles.reset, { color: c.muted }]}>{`You get ${quota} again on ${dayMonth(resetsAt, new Date())}.`}</Text>
      ) : null}
      <View style={styles.action}>
        <Button label="Search homes" onPress={() => router.dismissTo('/properties')} />
      </View>
    </OverlapCard>
  );
}

const styles = StyleSheet.create({
  count: { marginTop: 2 },
  pieces: { marginTop: 14, flexDirection: 'row', gap: 8 },
  piece: { flex: 1, height: 52, borderRadius: radius.control, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center' },
  track: { marginTop: 14, height: 10, borderRadius: radius.pill, overflow: 'hidden' },
  bar: { height: 10, borderRadius: radius.pill },
  reset: { marginTop: 10 },
  action: { marginTop: 14 },
});
