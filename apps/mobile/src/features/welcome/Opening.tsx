import { useEffect, useState } from 'react';
import { Animated, StyleSheet } from 'react-native';
import { useIsFetching, type QueryClient } from '@tanstack/react-query';
import { standardEase, useReduceMotion } from '@/lib/motion';
import { LOGO_MADE_MS, LogoLoader } from './LogoLoader';

/** Between one answer and the question it leads to (the city, then its homes), nothing is being asked for a moment. */
const SETTLE_MS = 120;
const FADE_MS = 220;
/** A page that takes longer than this shows whatever it has. */
const LONGEST_MS = 7000;

interface OpeningProps {
  /** Outside its provider: this stands beside the app, not in it. */
  queryClient: QueryClient;
  /** False until the app's letters have loaded, so no word shows in the phone's own. */
  hasWords: boolean;
  /** The first page is drawn underneath. */
  isPageUp: boolean;
  /** It is laid out, so what the phone showed until now can go without a white moment between. */
  onShown: () => void;
  onDone: () => void;
}

/**
 * The logo animation over the first page while that page loads, so the app opens on
 * real homes and not on grey blocks. The logo is made once and stays, with a spinner under
 * it while the page is not ready. With Reduce Motion it stands made from the start, and
 * only for as long as the page needs.
 */
export function Opening({ queryClient, hasWords, isPageUp, onShown, onDone }: OpeningProps) {
  const isReduced = useReduceMotion();
  const [isMade, setMade] = useState(false);
  const [isLate, setLate] = useState(false);
  useEffect(() => {
    const made = setTimeout(() => setMade(true), LOGO_MADE_MS);
    const late = setTimeout(() => setLate(true), LONGEST_MS);
    return () => {
      clearTimeout(made);
      clearTimeout(late);
    };
  }, []);

  const isAsking = useIsFetching(undefined, queryClient) > 0;
  const isStanding = isMade || isReduced;
  const isDone = isPageUp && isStanding && (!isAsking || isLate);
  // A question asked while it settles still holds the logo; once it has begun to fade it goes.
  const [isLeaving, setLeaving] = useState(false);
  useEffect(() => {
    if (!isDone) return;
    const settled = setTimeout(() => setLeaving(true), SETTLE_MS);
    return () => clearTimeout(settled);
  }, [isDone]);
  const [opacity] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (!isLeaving) return;
    const fade = Animated.timing(opacity, {
      toValue: 0,
      duration: FADE_MS,
      easing: standardEase,
      useNativeDriver: true,
    });
    fade.start(({ finished }) => {
      if (finished) onDone();
    });
    return () => fade.stop();
  }, [isLeaving, opacity, onDone]);

  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, { opacity }]}
      accessibilityViewIsModal
      onLayout={onShown}
    >
      <LogoLoader isOpening hasWords={hasWords} isWaiting={isStanding && !isDone && !isLeaving} />
    </Animated.View>
  );
}
