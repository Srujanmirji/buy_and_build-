import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Photo } from '@/features/ui/Photo';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { tradePlural } from './providerDisplay';
import { tradePhoto } from './tradePhotos';

/** Two uneven columns, as drawn: tall over short, then short over tall. */
const COLUMNS = [
  [
    { trade: 'electricians', isTall: true },
    { trade: 'contractors', isTall: false },
  ],
  [
    { trade: 'plumbers', isTall: false },
    { trade: 'architects', isTall: true },
  ],
] as const;

/** "Find by trade" on Services' Home. */
export function TradeTiles({ onOpen }: { onOpen: (trade: string) => void }) {
  const c = useColors();
  return (
    <View style={styles.columns}>
      {COLUMNS.map((column) => (
        <View key={column[0].trade} style={styles.column}>
          {column.map(({ trade, isTall }) => (
            <Pressable
              key={trade}
              onPress={() => onOpen(trade)}
              accessibilityRole="button"
              accessibilityLabel={tradePlural(trade)}
              style={({ pressed }) => pressed && styles.pressed}
            >
              <View style={[styles.photo, isTall ? styles.tall : styles.short]}>
                <Photo source={tradePhoto(trade, 'tile')} />
              </View>
              {/* One word in half a phone: it shrinks to fit rather than breaking in the middle. */}
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.5}
                maxFontSizeMultiplier={1.6}
                style={[textStyles.title, styles.name, { color: c.ink }]}
              >
                {tradePlural(trade)}
              </Text>
            </Pressable>
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  columns: { flexDirection: 'row', gap: 12 },
  column: { flex: 1, gap: 28 },
  photo: { borderRadius: radius.card, borderCurve: 'continuous', overflow: 'hidden' },
  tall: { aspectRatio: 180 / 300 },
  short: { aspectRatio: 180 / 200 },
  name: { marginTop: 12 },
  pressed: { opacity: 0.75 },
});
