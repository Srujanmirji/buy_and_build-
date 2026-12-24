import { StyleSheet, Text, View } from 'react-native';
import { Icon } from '@/features/ui/Icon';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

const LEAD = 'Too many tries. ';

/** The red panel over the number when the server has paused it. `message` is `lockedMessage`'s. */
export function LockedNotice({ message }: { message: string }) {
  const c = useColors();
  return (
    <View accessible accessibilityRole="alert" style={[styles.panel, { backgroundColor: c.dangerPale }]}>
      <Icon name="clock" size={36} color={c.danger} />
      <View style={styles.words}>
        <Text style={[textStyles.labelSmall, { color: c.danger }]}>{LEAD.trim()}</Text>
        <Text style={[textStyles.heading, { color: c.danger }]}>{message.replace(LEAD, '')}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 14,
    paddingHorizontal: 16,
    marginBottom: 16,
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
  words: { flex: 1 },
});
