import { useEffect } from 'react';
import { AccessibilityInfo } from 'react-native';

/**
 * Speaks a message to VoiceOver when it appears or changes; empty says nothing.
 * iPhone only, where `accessibilityLiveRegion` does nothing. Put that on the
 * drawn words as well: it is what speaks them on Android.
 */
export function useAnnounce(message: string): void {
  useEffect(() => {
    if (message && process.env.EXPO_OS === 'ios') AccessibilityInfo.announceForAccessibility(message);
  }, [message]);
}
