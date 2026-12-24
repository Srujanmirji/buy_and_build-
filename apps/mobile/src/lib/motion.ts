import { useEffect, useState } from 'react';
import { AccessibilityInfo, Easing } from 'react-native';

/** The design's two curves. Animate only `transform` and `opacity`, on the native driver. */
export const standardEase = Easing.bezier(0.32, 0.72, 0, 1);
export const popEase = Easing.bezier(0.34, 1.56, 0.64, 1);

/** True when the phone asks for less motion: then nothing slides or scales, and only opacity may change. */
export function useReduceMotion(): boolean {
  const [isReduced, setReduced] = useState(false);
  useEffect(() => {
    let isCurrent = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((value) => {
      if (isCurrent) setReduced(value);
    });
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    return () => {
      isCurrent = false;
      subscription.remove();
    };
  }, []);
  return isReduced;
}
