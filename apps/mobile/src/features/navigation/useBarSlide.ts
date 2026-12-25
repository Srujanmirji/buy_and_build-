import { useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Animated, PanResponder } from 'react-native';
import { standardEase, useReduceMotion } from '@/lib/motion';
import { slideIndex, slideLeft } from './barMetrics';

/** Less than this is a tap with an unsteady finger. */
const SLIDE_START = 6;
const SETTLE_MS = 240;
const CATCH_UP_MS = 140;

interface BarSlideOptions {
  /** How many places the bar has, and how wide each is; 0 until it is measured. */
  count: number;
  cell: number;
  /** From the window's left edge to the first place. */
  left: number;
  /** The open tab, or -1 when it is not one of the places. */
  selected: number;
  onPick: (index: number) => void;
}

/** The place under the finger, and whether the finger is still down. */
interface Slide {
  index: number;
  isDown: boolean;
}

/**
 * The selected pill of the tab bar: it moves to a tab that was tapped, follows a
 * finger sliding along the bar, and opens the place where the finger lets go.
 */
export function useBarSlide({ count, cell, left, selected, onPick }: BarSlideOptions) {
  const isReduced = useReduceMotion();
  const [x] = useState(() => new Animated.Value(0));
  /** What is left of the way to the finger, when the finger went down away from the pill. */
  const [lead] = useState(() => new Animated.Value(0));
  const [lift] = useState(() => new Animated.Value(0));
  const [slide, setSlide] = useState<Slide | null>(null);
  const shown = useRef({ index: -1, cell: 0 });
  const index = slide ? slide.index : selected;
  const isDown = slide?.isDown ?? false;

  const responder = useMemo(() => {
    const over = (pageX: number): Slide => ({
      index: slideIndex(pageX - left, cell, count),
      isDown: true,
    });
    const letGo = (next: Slide | null) => {
      Animated.timing(lift, {
        toValue: 0,
        duration: SETTLE_MS,
        easing: standardEase,
        useNativeDriver: true,
      }).start();
      setSlide(next);
    };
    return PanResponder.create({
      // Taken from the button under the finger, which then does not count as pressed. Slanted slides
      // count too: a thumb moves in an arc, and nothing else on the bar answers to a drag.
      onMoveShouldSetPanResponderCapture: (_, { dx }) => cell > 0 && Math.abs(dx) > SLIDE_START,
      onPanResponderGrant: (_, gesture) => {
        setSlide(over(gesture.moveX));
        x.stopAnimation((from) => {
          const to = slideLeft(gesture.moveX - left, cell, count);
          x.setValue(to);
          lead.setValue(isReduced ? 0 : from - to);
          Animated.timing(lead, {
            toValue: 0,
            duration: CATCH_UP_MS,
            useNativeDriver: true,
          }).start();
        });
        if (!isReduced)
          Animated.spring(lift, {
            toValue: 1,
            speed: 20,
            bounciness: 8,
            useNativeDriver: true,
          }).start();
      },
      onPanResponderMove: (_, { moveX }) => {
        x.setValue(slideLeft(moveX - left, cell, count));
        const next = over(moveX);
        setSlide((now) => (now?.isDown && now.index === next.index ? now : next));
      },
      onPanResponderRelease: (_, { moveX }) => letGo({ ...over(moveX), isDown: false }),
      onPanResponderTerminate: () => letGo(null),
      onPanResponderTerminationRequest: () => false,
    });
  }, [cell, count, isReduced, lead, left, lift, x]);

  const pick = useEffectEvent(onPick);
  useLayoutEffect(() => {
    const last = shown.current;
    shown.current = { index, cell };
    if (isDown || index < 0) return;
    const isLettingGo = slide !== null;
    if (isLettingGo) pick(index);
    const done = () => setSlide((now) => (now?.isDown ? now : null));
    // Nothing to slide from: the first drawing, a new width, or back from the tile.
    if (isReduced || last.index < 0 || last.cell !== cell) {
      x.setValue(index * cell);
      if (isLettingGo) done();
      return;
    }
    Animated.timing(x, {
      toValue: index * cell,
      duration: SETTLE_MS,
      easing: standardEase,
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished && isLettingGo) done();
    });
  }, [cell, index, isDown, isReduced, slide, x]);

  const translate = useMemo(() => Animated.add(x, lead), [x, lead]);
  return { x: translate, lift, index, isSliding: slide !== null, handlers: responder.panHandlers };
}
