import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ScrollView,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useFieldInView } from '@/features/ui/useFieldInView';
import { useReduceMotion } from '@/lib/motion';
import { usePageTop } from '@/lib/pageTop';
import { useKeyboardCover } from '@/lib/useKeyboardInset';
import { ShownProblems, type Problem } from './problems';

interface WizardScrollProps {
  /** An agent or builder is asked who they are first, so changing it rearranges the page: show its top. */
  isWho: boolean;
  /** Goes up each time Next is refused, which brings the first problem into sight. */
  refusals: number;
  onScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
  contentContainerStyle: StyleProp<ViewStyle>;
  children: ReactNode;
}

/** How far down the page a problem is put. */
const PROBLEM_PLACE = 0.45;

/**
 * A step's page, keeping the field being typed in above the keyboard. The
 * wizard keys it by step, so each opens at its top, its scroll position forgotten.
 */
export function WizardScroll({
  isWho,
  refusals,
  onScroll,
  contentContainerStyle,
  children,
}: WizardScrollProps) {
  const fieldInView = useFieldInView(useKeyboardCover() > 0);
  const scroll = fieldInView.ref;
  const pageTop = usePageTop();
  // Not as it opens: it is at its top already, and iPhone has yet to make room for the status bar.
  const shownWho = useRef(isWho);
  useEffect(() => {
    if (shownWho.current === isWho) return;
    shownWho.current = isWho;
    scroll.current?.scrollTo({ y: pageTop, animated: false });
  }, [isWho, pageTop, scroll]);

  const [problems] = useState(() => new Set<Problem>());
  const offset = useRef(0);
  const contentHeight = useRef(0);
  const isStill = useReduceMotion();
  useEffect(() => {
    if (refusals === 0) return undefined;
    // After the layout that makes room for the messages.
    const frame = requestAnimationFrame(() => {
      const tops: number[] = [];
      scroll.current?.getNativeScrollRef()?.measureInWindow((_x, top, _width, height) => {
        for (const problem of problems)
          problem.measureInWindow((_problemX, problemTop) => tops.push(problemTop));
        requestAnimationFrame(() => {
          const first = Math.min(...tops) - top;
          // The message sits under its field, so it is placed low enough to show both.
          const place = height * PROBLEM_PLACE;
          if (tops.length > 0 && (first < place / 2 || first > height * 0.8)) {
            // Kept to the page by hand: `scrollToOverflowEnabled` lets iPhone go past its end.
            const end = contentHeight.current - height;
            scroll.current?.scrollTo({
              y: Math.max(pageTop, Math.min(end, offset.current + first - place)),
              animated: !isStill,
            });
          }
        });
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [refusals, problems, scroll, isStill, pageTop]);
  return (
    <ShownProblems value={problems}>
      <ScrollView
        {...fieldInView}
        onScroll={(event) => {
          fieldInView.onScroll(event);
          offset.current = event.nativeEvent.contentOffset.y;
          onScroll(event);
        }}
        onContentSizeChange={(_width, height) => {
          contentHeight.current = height;
        }}
        contentInsetAdjustmentBehavior="automatic"
        scrollToOverflowEnabled
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={contentContainerStyle}
      >
        {children}
      </ScrollView>
    </ShownProblems>
  );
}
