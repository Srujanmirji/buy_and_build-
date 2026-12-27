import { StyleSheet, Text, View } from 'react-native';
import { Icon, type IconName } from '@/features/ui/Icon';
import { textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

/** A small icon and a sentence, straight on the page or inside a card. */
export function NoteLine({
  icon,
  text,
  isGood = false,
  isLive = false,
}: {
  icon: IconName;
  text: string;
  isGood?: boolean;
  /** Read out when it appears. */
  isLive?: boolean;
}) {
  const c = useColors();
  return (
    <View style={styles.line}>
      <Icon name={icon} color={isGood ? c.good : c.accent} />
      <Text
        accessibilityLiveRegion={isLive ? 'polite' : undefined}
        style={[textStyles.body, styles.words, { color: c.ink }]}
      >
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', gap: 12 },
  words: { flex: 1, minWidth: 0 },
});
