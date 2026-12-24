import { useEffect, type ReactNode } from 'react';
import { ScrollView, type NativeScrollEvent, type NativeSyntheticEvent, type StyleProp, type ViewStyle } from 'react-native';
import { useFieldInView } from '@/features/ui/useFieldInView';
import { useKeyboardCover } from '@/lib/useKeyboardInset';

interface WizardScrollProps {
  /** An agent or builder is asked who they are first, so changing it rearranges the page: show its top. */
  isWho: boolean;
  onScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
  contentContainerStyle: StyleProp<ViewStyle>;
  children: ReactNode;
}

/**
 * A step's page, keeping the field being typed in above the keyboard. The
 * wizard keys it by step, so each opens at its top, its scroll position forgotten.
 */
export function WizardScroll({ isWho, onScroll, contentContainerStyle, children }: WizardScrollProps) {
  const fieldInView = useFieldInView(useKeyboardCover() > 0);
  const scroll = fieldInView.ref;
  useEffect(() => scroll.current?.scrollTo({ y: 0, animated: false }), [isWho, scroll]);
  return (
    <ScrollView
      {...fieldInView}
      onScroll={(event) => {
        fieldInView.onScroll(event);
        onScroll(event);
      }}
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={contentContainerStyle}
    >
      {children}
    </ScrollView>
  );
}
