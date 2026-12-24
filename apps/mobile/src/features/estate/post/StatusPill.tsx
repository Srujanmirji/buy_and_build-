import { StyleSheet, Text, View } from 'react-native';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

/** "Live" or "Waiting for approval", on solid blue: `Badge`'s properties tone is the pale one. */
export function StatusPill({ label }: { label: string }) {
  const c = useColors();
  return (
    <View style={[styles.pill, { backgroundColor: c.properties }]}>
      <Text style={[textStyles.captionStrong, { color: c.ink }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: { alignSelf: 'flex-start', minHeight: 28, justifyContent: 'center', paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.badge, borderCurve: 'continuous' },
});
