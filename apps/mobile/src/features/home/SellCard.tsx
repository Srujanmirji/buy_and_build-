import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/features/ui/Button';
import { pageEdge, radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

/** "Selling yours?", on the section's tint. */
export function SellCard() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ paddingTop: 16, paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right }}>
      <View style={[styles.card, { backgroundColor: c.tint }]}>
        <View style={styles.words}>
          <Text style={[textStyles.titleSmall, { color: c.ink }]} accessibilityRole="header">
            Selling yours?
          </Text>
          <Text style={[textStyles.body, { color: c.ink }]}>Post it free. Rent it out or sell it.</Text>
        </View>
        <Button label="Post it" variant="dark" size="small" accessibilityLabel="Post your property" onPress={() => router.push('/sell')} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12, padding: 14, borderRadius: radius.card, borderCurve: 'continuous' },
  words: { flexGrow: 1, flexShrink: 1, flexBasis: 180, gap: 2 },
});
