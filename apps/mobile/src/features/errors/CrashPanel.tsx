import { ScrollView, StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { Button } from '@/features/ui/Button';
import { HousePanel } from '@/features/ui/HousePanel';
import { pageEdge } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

/** The clock and the phone's own bar, on the tallest phones: the crash may be in what measures them. */
const CLEAR = 72;

/** What a person sees where a screen broke. It leans on nothing that could be what failed. */
export function CrashPanel({ onRetry, onHome }: { onRetry: () => void; onHome?: () => void }) {
  const c = useColors();
  return (
    <ScrollView style={{ backgroundColor: c.surface }} contentContainerStyle={styles.screen}>
      <StatusBar style="auto" />
      <HousePanel
        isAlert
        look="danger"
        icon="warning"
        title="This page stopped working"
        message={`It isn’t anything you did. Try again${onHome ? ', or start from Home' : ' in a moment'}.`}
      >
        <View style={styles.actions}>
          <Button label="Try again" onPress={onRetry} />
          {onHome ? <Button label="Go to Home" variant="secondary" onPress={onHome} /> : null}
        </View>
      </HousePanel>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flexGrow: 1, paddingTop: CLEAR, paddingBottom: CLEAR, paddingHorizontal: pageEdge },
  actions: { gap: 10 },
});
