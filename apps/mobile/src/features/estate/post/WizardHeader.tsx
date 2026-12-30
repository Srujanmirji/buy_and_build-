import type { ReactNode, RefObject } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StepProgress } from '@/features/ui/StepProgress';
import { displayMaxScale, pageEdge, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

interface WizardHeaderProps {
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

/**
 * The top of a posting page: how far along the form is, and the page's question.
 * It scrolls with the page; the bar with the cross is pinned above it by the page.
 */
export function WizardHeader({
  progress,
  title,
  lead,
  isSmallTitle = false,
  headingRef,
  children,
}: WizardHeaderProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const sides = { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right };
  return (
    <>
      {progress ? (
        <View style={[styles.progress, sides, { backgroundColor: c.page }]}>
          <StepProgress {...progress} />
        </View>
      ) : null}
      <View style={[styles.question, sides]}>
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
  // As `ScreenHeader` draws what goes below its bar.
  progress: {
    paddingTop: 10,
    paddingBottom: 14,
    borderBottomLeftRadius: 22,
    borderBottomRightRadius: 22,
    borderCurve: 'continuous',
  },
  question: { paddingTop: 20, paddingBottom: 14, gap: 4 },
});
