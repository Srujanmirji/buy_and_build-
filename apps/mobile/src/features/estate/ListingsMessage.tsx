import { StyleSheet, Text, View } from 'react-native';
import { Button } from '@/features/ui/Button';
import { HousePanel } from '@/features/ui/HousePanel';
import type { IconName } from '@/features/ui/Icon';
import { textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

interface ListingsMessageProps {
  /** The space above it, which the design sets for each screen. */
  top: number;
  icon?: IconName;
  title: string;
  /** Bold, between the title and the message: the filters that matched nothing. */
  line?: string;
  message: string;
  action?: { label: string; onPress: () => void };
  /** Read out as it appears: something the person was waiting for failed. */
  isAlert?: boolean;
}

/** Nothing to list (NoResults, SavedEmpty), in a house. */
export function ListingsMessage({ top, icon, title, line, message, action, isAlert = false }: ListingsMessageProps) {
  const c = useColors();
  return (
    <View style={{ marginTop: top }}>
      <HousePanel
        tone="properties"
        icon={icon}
        title={title}
        message={line ? undefined : message}
        isAlert={isAlert}
        // The panel has no slot for a bold line, and its floor, where its buttons go, is behind
        // the tab bar under the search header: so all of it goes where a picture would.
        art={
          <View style={styles.art}>
            {line ? (
              <View style={styles.words}>
                <Text style={[textStyles.rowTitle, styles.centre, { color: c.ink }]}>{line}</Text>
                <Text style={[textStyles.body, styles.centre, styles.message, { color: c.ink }]}>{message}</Text>
              </View>
            ) : null}
            {action ? <Button label={action.label} onPress={action.onPress} /> : null}
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  art: { alignSelf: 'stretch', gap: 16 },
  // 8 under the title, not the picture's 16.
  words: { alignItems: 'center', gap: 6, marginTop: -8 },
  centre: { textAlign: 'center' },
  message: { maxWidth: 300 },
});
