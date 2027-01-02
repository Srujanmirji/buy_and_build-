import { StyleSheet, Text, View } from 'react-native';
import type { ServiceOffering } from '@buybuild/contracts/types';
import { Icon, type IconName } from '@/features/ui/Icon';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

/** The services an expert or a business set up, without their prices; nothing when there are none. */
export function OfferingsCard({
  offerings,
  icon,
}: {
  offerings: readonly ServiceOffering[];
  icon: IconName;
}) {
  const c = useColors();
  if (offerings.length === 0) return null;
  return (
    <OverlapCard>
      <Text style={[textStyles.heading, { color: c.ink }]} accessibilityRole="header">
        How they can help
      </Text>
      {offerings.map((offering) => (
        <View key={offering.id} style={styles.offering} accessible>
          <Icon name={icon} size={21} color={c.accent} />
          <View style={styles.grow}>
            <Text style={[textStyles.rowTitle, { color: c.ink }]}>{offering.title}</Text>
            {offering.inclusions ? (
              <Text style={[textStyles.note, { color: c.muted }]}>{offering.inclusions}</Text>
            ) : null}
          </View>
        </View>
      ))}
      <Text style={[textStyles.note, styles.under, { color: c.muted }]}>
        Prices are agreed directly with the professional.
      </Text>
    </OverlapCard>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  under: { marginTop: 8 },
  offering: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 8,
  },
});
