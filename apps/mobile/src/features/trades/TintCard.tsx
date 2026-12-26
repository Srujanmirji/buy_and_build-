import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { Button } from '@/features/ui/Button';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

/** The tinted card with words at the left and one dark button at the right. */
export function TintCard({
  title,
  message,
  label,
  accessibilityLabel,
  onPress,
}: {
  title: string;
  message: string;
  label: string;
  accessibilityLabel?: string;
  onPress: () => void;
}) {
  const c = useColors();
  return (
    <View style={[styles.card, { backgroundColor: c.tint }]}>
      <View style={styles.words}>
        <Text style={[textStyles.heading, { color: c.ink }]} accessibilityRole="header">
          {title}
        </Text>
        <Text style={[textStyles.body, { color: c.ink }]}>{message}</Text>
      </View>
      <Button
        label={label}
        accessibilityLabel={accessibilityLabel}
        variant="dark"
        size="small"
        onPress={onPress}
      />
    </View>
  );
}

/** For tradespeople: the way to list a business. */
export function ListWorkCard() {
  return (
    <TintCard
      title="Do you do this work?"
      message="List your business free."
      label="List it"
      accessibilityLabel="List your business"
      onPress={() => router.push('/sell/service')}
    />
  );
}

/** For somebody who cannot name the trade: our own team. */
export function AskUsCard() {
  return (
    <TintCard
      title="Not sure who you need?"
      message="Tell us the work. Our team will reply."
      label="Ask us"
      onPress={() => router.push('/support/new')}
    />
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  words: { flexGrow: 1, flexShrink: 1, flexBasis: 180, gap: 2 },
});
