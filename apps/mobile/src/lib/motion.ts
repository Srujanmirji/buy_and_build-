import { useSyncExternalStore } from 'react';
import { AccessibilityInfo, Easing } from 'react-native';

/** The design's two curves. Animate only `transform` and `opacity`, on the native driver. */
export const standardEase = Easing.bezier(0.32, 0.72, 0, 1);
export const popEase = Easing.bezier(0.34, 1.56, 0.64, 1);

/** One answer for the whole app, asked as it opens: a part that mounts later must not slide once before it knows. */
let isReduced = false;
const listeners = new Set<() => void>();
function setReduced(value: boolean): void {
  isReduced = value;
  listeners.forEach((listener) => listener());
}
void AccessibilityInfo.isReduceMotionEnabled().then(setReduced);
AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);

function watch(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** True when the phone asks for less motion: then nothing slides or scales, and only opacity may change. */
export function useReduceMotion(): boolean {
  return useSyncExternalStore(watch, () => isReduced);
}
