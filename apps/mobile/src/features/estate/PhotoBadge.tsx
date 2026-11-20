import { StyleSheet, Text, View } from 'react-native';
import { Icon } from '@/features/ui/Icon';
import { useColors } from '@/lib/useColors';
import { radius, textStyles } from '@/lib/theme';

/** "Verified owner" over a card's photo: green, with a tick and the words, never colour alone. */
export function PhotoBadge({ label }: { label: string }) {
  const c = useColors();
  return (
    <View style={[styles.badge, { backgroundColor: c.successPale }]}>
      <Icon name="check" size={12} color={c.success} />
      <Text style={[textStyles.caption, { color: c.success }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    position: 'absolute',
    left: 10,
    top: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radius.pill,
  },
});
