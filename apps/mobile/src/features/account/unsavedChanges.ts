import { Alert } from 'react-native';
import { useNavigation } from 'expo-router';
import { usePreventRemove } from 'expo-router/react-navigation';
import { leaveDecision } from './profileForm';

interface FormState {
  isDirty: boolean;
  isSaving: boolean;
  /** Runs when the person chooses Discard, for what was also kept on the phone. */
  onDiscard?: () => void;
}

/** Back, Done or Close: leaves, asks first, or waits for the save's answer. */
export function leaveForm(form: FormState, leave: () => void): void {
  const decision = leaveDecision(form);
  if (decision === 'leave') return leave();
  if (decision === 'ask') {
    Alert.alert('Discard your changes?', 'What you changed is not saved.', [
      { text: 'Keep editing', style: 'cancel' },
      {
        text: 'Discard',
        style: 'destructive',
        onPress: () => {
          form.onDiscard?.();
          leave();
        },
      },
    ]);
  }
}

/**
 * For a full page: the header's Back, the iPhone swipe and Android Back all ask
 * the same question. Buttons on the page only need `router.back()`.
 */
export function useUnsavedChangesGuard(form: FormState): void {
  const navigation = useNavigation();
  usePreventRemove(form.isDirty || form.isSaving, ({ data }) =>
    leaveForm(form, () => navigation.dispatch(data.action)),
  );
}
