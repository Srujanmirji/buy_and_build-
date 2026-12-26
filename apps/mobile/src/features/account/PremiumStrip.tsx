import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { usePremiumAccess } from '@/features/premium/useMembership';
import { Button } from '@/features/ui/Button';
import { Icon } from '@/features/ui/Icon';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

/** Premium, only while something is on sale or the account already pays (see showsPremium). */
export function PremiumStrip({ userId }: { userId: string }) {
  const c = useColors();
  const { isVisible, premium } = usePremiumAccess(userId);
  if (!isVisible) return null;
  const members = premium?.memberMonthlyReveals;
  return (
    <View style={[styles.strip, { backgroundColor: c.tintStrong }]}>
      <Icon name="star" color={c.ink} />
      <View style={styles.words}>
        <Text style={[textStyles.rowTitle, { color: c.ink }]}>Premium</Text>
        <Text style={[textStyles.note, { color: c.ink }]}>
          {members ? `${members} owner numbers a month, not ${premium.freeMonthlyReveals}` : 'More owner numbers each month'}
        </Text>
      </View>
      <Button label="See plans" accessibilityLabel="Premium, see plans" variant="dark" size="pill" onPress={() => router.push('/premium')} />
    </View>
  );
}

const styles = StyleSheet.create({
  strip: { marginTop: 14, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: radius.card, borderCurve: 'continuous' },
  words: { flex: 1, minWidth: 0, gap: 1 },
});
