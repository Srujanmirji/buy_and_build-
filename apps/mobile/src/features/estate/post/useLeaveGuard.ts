import { useCallback, useEffect, useRef } from 'react';
import { useFocusEffect } from 'expo-router';
import { Alert, AppState, BackHandler } from 'react-native';
import { EMPTY_DRAFT, type OwnerListingDraft } from '@buybuild/utils/listing-form/post-property';
import { answersHeld, type DraftStep } from './draftFlow';
import { leaveWarning, type LeaveWork } from './wizardLeave';

/** Remembers what was last saved, and asks before the form closes on anything newer. */
export function useLeaveGuard() {
  const saved = useRef<OwnerListingDraft>(EMPTY_DRAFT);
  /** What was just loaded, whole; or, with the step a save was sent from, what of it was sent. */
  const markSaved = useCallback((draft: OwnerListingDraft, sent?: { from: DraftStep; accountPhone?: string }) => {
    saved.current = sent ? answersHeld(saved.current, draft, sent.from, sent.accountPhone) : draft;
  }, []);
  const leave = (work: Omit<LeaveWork, 'saved'>, close: () => void) => {
    const warning = leaveWarning({ ...work, saved: saved.current });
    if (!warning) return close();
    Alert.alert(warning.title, warning.message, [
      { text: 'Stay', style: 'cancel' },
      { text: 'Leave', style: 'destructive', onPress: close },
    ]);
  };
  return { markSaved, leave };
}

/**
 * Android's Back while a step is on screen; `onBack` says whether it dealt with
 * it. A component, so it listens only while the form itself is drawn.
 */
export function OnAndroidBack({ onBack }: { onBack: () => boolean }) {
  useFocusEffect(
    useCallback(() => {
      const subscription = BackHandler.addEventListener('hardwareBackPress', onBack);
      return () => subscription.remove();
    }, [onBack]),
  );
  return null;
}

/** Runs as the app goes to the background, where the phone may close it without another word. */
export function OnBackground({ run }: { run: () => void }) {
  const latest = useRef(run);
  useEffect(() => {
    latest.current = run;
  });
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background') latest.current();
    });
    return () => subscription.remove();
  }, []);
  return null;
}
