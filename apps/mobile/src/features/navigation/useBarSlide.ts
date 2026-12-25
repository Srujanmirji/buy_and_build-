import { useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Animated, PanResponder } from 'react-native';
import { standardEase, useReduceMotion } from '@/lib/motion';
import { slideIndex, slideLeft } from './barMetrics';

/** Less than this is a tap with an unsteady finger; a button allows a held one the same. */
const SLIDE_START = 10;
const SETTLE_MS = 260;
const CATCH_UP_MS = 140;
/** The item under the drop is drawn this much larger, as under a lens. */
const MAGNIFY = 0.14;
/** How far a fast finger (points per millisecond) pulls the drop out, and the most it may. */
const STRETCH_PER_SPEED = 0.16;
const STRETCH_MAX = 0.28;
/** Each move counts this much, so an uneven finger does not make the drop shake. */
const STRETCH_SMOOTHING = 0.25;
const STRETCH_BACK_MS = 200;

interface BarSlideOptions {
  /** How many places the bar has, and how wide each is; 0 until it is measured. */
  count: number;
  cell: number;
  /** From the window's left edge to the first place. */
  left: number;
  /** The open tab, or -1 when it is not one of the places. */
  selected: number;
  /** The pill becomes a drop that rises off the bar while it moves. Off, it only moves. */
  hasDrop: boolean;
  onPick: (index: number) => void;
}

/** The place under the finger, and whether the finger is still down. */
interface Slide {
  index: number;
  isDown: boolean;
}

/** How far the drop is pulled out of shape, from 0. */
function createStretch() {
  const value = new Animated.Value(0);
  let pulled = 0;
  return {
    value,
    /** Set outright: an animation started anew on every move would never get past its first frame. */
    follow(speed: number) {
      const target = Math.min(Math.abs(speed) * STRETCH_PER_SPEED, STRETCH_MAX);
      pulled += (target - pulled) * STRETCH_SMOOTHING;
      value.setValue(pulled);
      // A finger that stops sends no more moves, so every move also starts the way back.
      Animated.timing(value, {
        toValue: 0,
        duration: STRETCH_BACK_MS,
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (finished) pulled = 0;
      });
    },
    /** A slide that was cut short can leave some behind. */
    clear() {
      pulled = 0;
      value.setValue(0);
    },
  };
}

/**
 * The selected pill of the tab bar: it moves to a tab that was tapped, follows a
 * finger sliding along the bar, and opens the place where the finger lets go.
 */
export function useBarSlide({ count, cell, left, selected, hasDrop, onPick }: BarSlideOptions) {
  const isReduced = useReduceMotion();
  const isLively = hasDrop && !isReduced;
  const [x] = useState(() => new Animated.Value(0));
  /** What is left of the way to the finger, when the finger went down away from the pill. */
  const [lead] = useState(() => new Animated.Value(0));
  /** 0 is the flat pill, 1 the drop risen off the bar. */
  const [lift] = useState(() => new Animated.Value(0));
  const [stretch] = useState(createStretch);
  const [slide, setSlide] = useState<Slide | null>(null);
  /** On its way to a tab that was tapped. */
  const [isTravelling, setTravelling] = useState(false);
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
          // The answer can come after a quick flick has let go; by then `gesture` is wiped.
          if (gesture.numberActiveTouches === 0) return;
          const to = slideLeft(gesture.moveX - left, cell, count);
          x.setValue(to);
          lead.setValue(isReduced ? 0 : from - to);
          Animated.timing(lead, {
            toValue: 0,
            duration: CATCH_UP_MS,
            useNativeDriver: true,
          }).start();
        });
        if (isLively) {
          Animated.spring(lift, {
            toValue: 1,
            speed: 20,
            bounciness: 8,
            useNativeDriver: true,
          }).start();
        }
      },
      onPanResponderMove: (_, { moveX, vx }) => {
        x.setValue(slideLeft(moveX - left, cell, count));
        if (isLively) stretch.follow(vx);
        const next = over(moveX);
        setSlide((now) => (now?.isDown && now.index === next.index ? now : next));
      },
      onPanResponderRelease: (_, { moveX }) => letGo({ ...over(moveX), isDown: false }),
      onPanResponderTerminate: () => letGo(null),
      onPanResponderTerminationRequest: () => false,
    });
  }, [cell, count, isLively, isReduced, lead, left, lift, stretch, x]);

  const pick = useEffectEvent(onPick);
  useLayoutEffect(() => {
    const last = shown.current;
    shown.current = { index, cell };
    if (isDown || index < 0) return;
    const isLettingGo = slide !== null;
    if (isLettingGo) pick(index);
    const done = () => {
      setSlide((now) => (now?.isDown ? now : null));
      setTravelling(false);
    };
    // Nothing to slide from: the first drawing, a new width, or back from the tile.
    if (isReduced || last.index < 0 || last.cell !== cell) {
      x.setValue(index * cell);
      done();
      return;
    }
    const moves = [
      Animated.timing(x, {
        toValue: index * cell,
        duration: SETTLE_MS,
        easing: standardEase,
        useNativeDriver: true,
      }),
    ];
    if (!isLettingGo && last.index !== index && isLively) {
      stretch.clear();
      setTravelling(true);
      moves.push(
        Animated.sequence([
          Animated.timing(lift, { toValue: 1, duration: SETTLE_MS / 2, useNativeDriver: true }),
          Animated.timing(lift, { toValue: 0, duration: SETTLE_MS / 2, useNativeDriver: true }),
        ]),
      );
    }
    // Both to the end, or the drop would vanish at full height while the phone is busy.
    Animated.parallel(moves, { stopTogether: false }).start(({ finished }) => {
      if (finished) done();
    });
  }, [cell, index, isDown, isLively, isReduced, lift, slide, stretch, x]);

  const moves = useMemo(() => {
    const at = Animated.add(x, lead);
    // Each item grows as the drop comes over it and shrinks as it leaves, with no step between.
    const zooms = Array.from({ length: cell > 0 ? count : 0 }, (_, place) =>
      Animated.add(
        1,
        Animated.multiply(
          lift,
          at.interpolate({
            inputRange: [(place - 1) * cell, place * cell, (place + 1) * cell],
            outputRange: [0, MAGNIFY, 0],
            extrapolate: 'clamp',
          }),
        ),
      ),
    );
    return { x: at, zooms };
  }, [cell, count, lead, lift, x]);

  return {
    ...moves,
    lift,
    stretch: stretch.value,
    index,
    isMoving: slide !== null || isTravelling,
    handlers: responder.panHandlers,
  };
}
