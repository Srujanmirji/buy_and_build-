import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from 'react';
import { ScrollView, type StyleProp, type ViewStyle } from 'react-native';
import { useFieldInView } from '@/features/ui/useFieldInView';
import { useReduceMotion } from '@/lib/motion';
import { useKeyboardCover } from '@/lib/useKeyboardInset';
import { ShownProblems, type Problem } from './problems';

interface WizardScrollProps {
  /** An agent or builder is asked who they are first, so changing it rearranges the page: show its top. */
  isWho: boolean;
  /** Goes up each time Next is refused, which brings the first problem into sight. */
  refusals: number;
  /** After each refusal: the words of the problems showing, from the top of the page down. */
  onProblems: (words: string[]) => void;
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
  onProblems,
  contentContainerStyle,
  children,
}: WizardScrollProps) {
  const fieldInView = useFieldInView(useKeyboardCover() > 0);
  const scroll = fieldInView.ref;
  // Not as it opens: it is at its top already.
  const shownWho = useRef(isWho);
  useEffect(() => {
    if (shownWho.current === isWho) return;
    shownWho.current = isWho;
    scroll.current?.scrollTo({ y: 0, animated: false });
  }, [isWho, scroll]);

  const [problems] = useState(() => new Map<Problem, string>());
  const offset = useRef(0);
  const isStill = useReduceMotion();
  const tellProblems = useEffectEvent(onProblems);
  useEffect(() => {
    if (refusals === 0) return undefined;
    // After the layout that makes room for the messages.
    const frame = requestAnimationFrame(() => {
      const shown: { top: number; words: string }[] = [];
      scroll.current?.getNativeScrollRef()?.measureInWindow((_x, top, _width, height) => {
        for (const [problem, words] of problems)
          problem.measureInWindow((_problemX, problemTop) =>
            shown.push({ top: problemTop, words }),
          );
        requestAnimationFrame(() => {
          const inOrder = [...shown].sort((a, b) => a.top - b.top);
          tellProblems(inOrder.map(({ words }) => words));
          if (!inOrder[0]) return;
          const first = inOrder[0].top - top;
          // The message sits under its field, so it is placed low enough to show both.
          const place = height * PROBLEM_PLACE;
          if (first < place / 2 || first > height * 0.8) {
            scroll.current?.scrollTo({
              y: Math.max(0, offset.current + first - place),
              animated: !isStill,
            });
          }
        });
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [refusals, problems, scroll, isStill]);
  return (
    <ShownProblems value={problems}>
      <ScrollView
        {...fieldInView}
        onScroll={(event) => {
          fieldInView.onScroll(event);
          offset.current = event.nativeEvent.contentOffset.y;
        }}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={contentContainerStyle}
      >
        {children}
      </ScrollView>
    </ShownProblems>
  );
}
