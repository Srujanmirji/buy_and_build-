import { StyleSheet, Text, View } from 'react-native';
import { Icon } from '@/features/ui/Icon';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

const LEAD = 'Too many tries. ';

/** Over the number when the server has paused it. `message` is `lockedMessage`'s, `until` the clock time it ends. */
export function LockedNotice({ message, until }: { message: string; until: string }) {
  const c = useColors();
  return (
    <View accessible accessibilityRole="alert" style={[styles.notice, { borderBottomColor: c.line }]}>
      <View style={[styles.circle, { backgroundColor: c.dangerPale }]}>
        <Icon name="lock" size={36} color={c.ink} />
      </View>
      <Text style={[textStyles.heading, styles.centre, { color: c.ink }]}>{LEAD.trim().replace('.', '')}</Text>
      <Text style={[textStyles.title, styles.centre, { color: c.danger }]}>{message.replace(LEAD, '').replace(/\.$/, '')}</Text>
      <Text style={[textStyles.body, styles.centre, styles.line, { color: c.muted }]}>{`That is at about ${until}. Asking sooner will not send a code.`}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  notice: { alignItems: 'center', gap: 4, paddingTop: 4, paddingBottom: 18, marginBottom: 16, borderBottomWidth: 1 },
  circle: { width: 84, height: 84, marginBottom: 12, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  centre: { textAlign: 'center' },
  line: { maxWidth: 280 },
});
