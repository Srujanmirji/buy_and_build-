import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { ScreenState } from '@/features/ui/ScreenState';
import { pageEdge } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

/** Before the form: the saved draft or listing is being read, or could not be. */
export function WizardStates({ isEditing, failure, onRetry }: { isEditing: boolean; failure: string | null; onRetry: () => void }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.screen, { backgroundColor: c.surface }]}>
      <ScreenHeader leading="close" isPinned />
      {failure === null ? (
        <View style={[styles.loading, { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right }]}>
          <LoadingSkeleton label={isEditing ? 'Opening your listing' : 'Looking for your saved listing'} variant="row" count={3} />
        </View>
      ) : (
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.fill}>
          <ScreenState
            kind="error"
            title={isEditing ? 'Could not open your listing' : 'Could not load your listing'}
            message={failure}
            action={{ label: 'Try again', onPress: onRetry }}
          />
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  fill: { flexGrow: 1 },
  loading: { paddingTop: 32 },
});
