import { useEffect, useState } from 'react';
import { Animated, StyleSheet } from 'react-native';
import { useIsFetching, type QueryClient } from '@tanstack/react-query';
import { standardEase, useReduceMotion } from '@/lib/motion';
import { LOGO_MADE_MS, LOGO_MADE_AGAIN_MS, LogoLoader } from './LogoLoader';

/** Between one answer and the question it leads to (the city, then its homes), nothing is being asked for a moment. */
const SETTLE_MS = 120;
const FADE_MS = 220;

interface OpeningProps {
  /** Outside its provider: this stands beside the app, not in it. */
  queryClient: QueryClient;
  /** False until the app's letters have loaded, so no word shows in the phone's own. */
  hasWords: boolean;
  /** The first page is drawn underneath. */
  isPageUp: boolean;
  onDone: () => void;
}

/**
 * The logo animation over the first page while that page loads, so the app opens on
 * real homes and not on grey blocks. It plays once at least; a slow page gets a second
 * round, and after that shows whatever it has. With Reduce Motion the finished logo
 * stands still, and only for as long as the page needs.
 */
export function Opening({ queryClient, hasWords, isPageUp, onDone }: OpeningProps) {
  const isReduced = useReduceMotion();
  const [isMade, setMade] = useState(false);
  const [isLate, setLate] = useState(false);
  useEffect(() => {
    const made = setTimeout(() => setMade(true), LOGO_MADE_MS);
    const late = setTimeout(() => setLate(true), LOGO_MADE_AGAIN_MS);
    return () => {
      clearTimeout(made);
      clearTimeout(late);
    };
  }, []);

  const isAsking = useIsFetching(undefined, queryClient) > 0;
  const isDone = isPageUp && (isMade || isReduced) && (!isAsking || isLate);
  const [opacity] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (!isDone) return;
    const fade = Animated.timing(opacity, {
      toValue: 0,
      delay: SETTLE_MS,
      duration: FADE_MS,
      easing: standardEase,
      useNativeDriver: true,
    });
    fade.start(({ finished }) => {
      if (finished) onDone();
    });
    return () => {
      fade.stop();
      opacity.setValue(1);
    };
  }, [isDone, opacity, onDone]);

  return (
    <Animated.View style={[StyleSheet.absoluteFill, { opacity }]} accessibilityViewIsModal>
      <LogoLoader isOpening hasWords={hasWords} />
    </Animated.View>
  );
}
