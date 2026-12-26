import { StyleSheet, Text, View } from 'react-native';
import { Icon } from '@/features/ui/Icon';
import { TextLink } from '@/features/ui/TextLink';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

/** The pincode in use, what it decides, and the way to change it. */
export function PincodeCard({ pincode, note, onChange }: { pincode: string; note: string; onChange: () => void }) {
  const c = useColors();
  return (
    <View style={[styles.card, { backgroundColor: c.page }]}>
      <Icon name="pin" size={20} color={c.ink} />
      <View style={styles.words}>
        <Text style={[textStyles.rowTitle, { color: c.ink }]}>{pincode}</Text>
        <Text style={[textStyles.note, { color: c.muted }]}>{note}</Text>
      </View>
      <TextLink label="Change" accessibilityLabel="Change pincode" variant="section" onPress={onChange} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 10, borderRadius: radius.card, borderCurve: 'continuous' },
  words: { flex: 1 },
});
