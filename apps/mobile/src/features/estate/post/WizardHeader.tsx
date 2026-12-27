import type { ReactNode, RefObject } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { StepProgress } from '@/features/ui/StepProgress';
import { displayMaxScale, pageEdge, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

interface WizardHeaderProps {
  /** On the bar: "Post a property". */
  bar: string;
  barNote?: string;
  onClose: () => void;
  /** Left out on a page that is part of a step. */
  progress?: { step: number; total: number; name: string };
  /** The page's question, on the ground under the bar. */
  title: string;
  lead?: string;
  /** The size of the headings under it, on the review: its title only names the first card. */
  isSmallTitle?: boolean;
  /** The wizard sends the screen reader here on each new page. */
  headingRef?: RefObject<Text | null>;
  /** Notes about the draft, under the lead. */
  children?: ReactNode;
}

/** The head of a posting page: the bar with a cross, how far along the form is, and the page's question. */
export function WizardHeader({
  bar,
  barNote,
  onClose,
  progress,
  title,
  lead,
  isSmallTitle = false,
  headingRef,
  children,
}: WizardHeaderProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  return (
    <>
      <ScreenHeader
        leading="close"
        onLeading={onClose}
        title={bar}
        subtitle={barNote}
        below={progress ? <StepProgress {...progress} /> : undefined}
      />
      <View
        style={[
          styles.question,
          { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right },
        ]}
      >
        <Text
          ref={headingRef}
          style={[isSmallTitle ? textStyles.heading : textStyles.display, { color: c.ink }]}
          accessibilityRole="header"
          maxFontSizeMultiplier={displayMaxScale}
        >
          {title}
        </Text>
        {lead ? <Text style={[textStyles.bodySmall, { color: c.muted }]}>{lead}</Text> : null}
        {children}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  question: { paddingTop: 20, paddingBottom: 14, gap: 4 },
});
