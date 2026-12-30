import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { ScreenState } from '@/features/ui/ScreenState';
import { pageEdge } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { CHOICE_TITLE, choiceMessage, type Load } from './useDraftLoad';

interface WizardStatesProps {
  load: Exclude<Load, { state: 'ready' }>;
  isEditing: boolean;
  onRetry: () => void;
  onContinue: () => void;
  onStartNew: () => void;
}

/** Before the form: the saved draft or listing is being read, could not be, or is offered beside a new one. */
export function WizardStates({ load, isEditing, onRetry, onContinue, onStartNew }: WizardStatesProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.screen, { backgroundColor: c.surface }]}>
      <ScreenHeader leading="close" isPinned />
      {load.state === 'loading' ? (
        <View style={[styles.loading, { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right }]}>
          <LoadingSkeleton label={isEditing ? 'Opening your listing' : 'Looking for your saved listing'} variant="row" count={3} />
        </View>
      ) : (
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.fill}>
          {load.state === 'choice' ? (
            <ScreenState
              kind="empty"
              icon="document"
              title={CHOICE_TITLE}
              message={choiceMessage(load.saved, load.isMissing)}
              action={{ label: 'Continue it', onPress: onContinue }}
              secondaryAction={{ label: 'Start a new one', onPress: onStartNew }}
            />
          ) : (
            <ScreenState
              kind="error"
              title={isEditing ? 'Could not open your listing' : 'Could not load your saved listing'}
              message={load.message}
              action={{ label: 'Try again', onPress: onRetry }}
              secondaryAction={isEditing ? undefined : { label: 'Start a new one', onPress: onStartNew }}
            />
          )}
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
