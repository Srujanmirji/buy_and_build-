import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/features/ui/Button';
import { CutOut } from '@/features/ui/CutOut';
import { TIMEOUT_MESSAGE, isOffline } from '@/lib/network';
import { pageEdge, radius, scale, shadows, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

interface ServicesProblemProps {
  error: Error;
  onRetry: () => void;
  /** The tab bar's room, kept inside the green so the colour runs under the bar. */
  bottom: number;
}

function words(error: Error): { title: string; message: string } {
  if (isOffline(error))
    return { title: 'You seem to be offline', message: 'Check your connection and try again.' };
  if (error.message === TIMEOUT_MESSAGE)
    return { title: 'This is taking too long', message: 'Check your connection and try again.' };
  return { title: 'Couldn’t load businesses', message: error.message };
}

/** Services' Home with nothing to show: the green block, one person and Try again. */
export function ServicesProblem({ error, onRetry, bottom }: ServicesProblemProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { title, message } = words(error);

  return (
    <View
      style={[
        styles.ground,
        {
          backgroundColor: c.services,
          paddingBottom: bottom,
          paddingLeft: pageEdge + insets.left,
          paddingRight: pageEdge + insets.right,
        },
      ]}
    >
      <View accessible accessibilityRole="alert" accessibilityLiveRegion="polite">
        <Text style={[textStyles.pageTitle, { color: c.ink }]}>{title}</Text>
        <Text style={[textStyles.body, styles.message, { color: c.ink }]}>{message}</Text>
      </View>
      <View style={styles.person}>
        <CutOut name="electricianCut" height={451 * scale} />
      </View>
      <View style={[styles.card, { backgroundColor: c.page }]}>
        <Button label="Try again" onPress={onRetry} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  ground: { flexGrow: 1, paddingTop: 30 },
  message: { marginTop: 10 },
  // The person stands behind the card.
  person: { flexGrow: 1, justifyContent: 'flex-end', marginTop: 16, marginBottom: -83 * scale },
  card: {
    padding: 14,
    borderRadius: radius.card,
    borderCurve: 'continuous',
    boxShadow: shadows.card,
  },
});
