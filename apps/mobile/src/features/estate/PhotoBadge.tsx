import { StyleSheet, Text, View } from 'react-native';
import { Icon } from '@/features/ui/Icon';
import { useColors } from '@/lib/useColors';
import { radius, textStyles } from '@/lib/theme';

/** "Verified owner", over a card's photo or inline in a row of badges: green, with a tick and the words, never colour alone. */
export function PhotoBadge({ label, isInline = false }: { label: string; isInline?: boolean }) {
  const c = useColors();
  return (
    <View style={[styles.badge, !isInline && styles.overPhoto, { backgroundColor: c.servicesPale }]}>
      <Icon name="check" size={12} color={c.ink} />
      <Text style={[textStyles.captionStrong, { color: c.ink }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  overPhoto: { position: 'absolute', left: 10, top: 10 },
  badge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 28,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.badge,
  },
});
