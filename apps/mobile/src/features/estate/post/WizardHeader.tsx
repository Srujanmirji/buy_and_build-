import type { ReactNode, RefObject } from 'react';
import { StyleSheet, Text } from 'react-native';
import { RoundIconButton } from '@/features/ui/RoundIconButton';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { StepProgress } from '@/features/ui/StepProgress';
import { displayMaxScale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

interface WizardHeaderProps {
  title: string;
  lead?: string;
  step: number;
  total: number;
  /** Tint under the words, for the first card to reach up into. */
  overlap: number;
  onBack: () => void;
  onClose: () => void;
  /** The wizard sends the screen reader here on each new step. */
  headingRef?: RefObject<Text | null>;
  isEditing?: boolean;
  isPinned?: boolean;
  /** Notes about the draft, under the lead and still on the tint. */
  children?: ReactNode;
}

/** The blue head of a posting page: back, where you are, close, the row of houses, the question. */
export function WizardHeader({ title, lead, step, total, overlap, onBack, onClose, headingRef, isEditing = false, isPinned, children }: WizardHeaderProps) {
  const c = useColors();
  return (
    <ScreenHeader
      tone="properties"
      leading="back"
      onLeading={onBack}
      overlap={overlap}
      isPinned={isPinned}
      right={
        <>
          {isEditing ? <Text style={[textStyles.heading, styles.edit, { color: c.ink }]}>Edit your listing</Text> : null}
          <Text style={[textStyles.labelSmall, styles.count, { color: c.ink }]}>
            {step} of {total}
          </Text>
          <RoundIconButton icon="close" label="Close" onPress={onClose} />
        </>
      }
      below={<StepProgress step={step} total={total} />}
    >
      {/* Drawn here, not as the header's title, which has no ref to move the screen reader to. */}
      <Text ref={headingRef} style={[textStyles.pageTitle, { color: c.ink }]} accessibilityRole="header" maxFontSizeMultiplier={displayMaxScale}>
        {title}
      </Text>
      {lead ? <Text style={[textStyles.body, styles.lead, { color: c.ink }]}>{lead}</Text> : null}
      {children}
    </ScreenHeader>
  );
}

const styles = StyleSheet.create({
  edit: { flex: 1 },
  // With the header's own 8, the drawn 12 to the cross.
  count: { marginRight: 4 },
  // The header spaces its children by 10; the lead sits 6 under the title.
  lead: { marginTop: -4 },
});
