import type { ReactNode } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { isCramped } from '@/features/account/layoutRules';
import { Button } from '@/features/ui/Button';
import { Icon } from '@/features/ui/Icon';
import { StickyAction } from '@/features/ui/StickyAction';
import { textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { useKeyboardCover } from '@/lib/useKeyboardInset';

interface WizardFooterProps {
  /** A refused save or post. */
  saveError: string;
  /** The step's first problem, which may be scrolled out of sight. */
  firstError: string | null;
  isReview: boolean;
  isEditing: boolean;
  isSaving: boolean;
  /** A video on its way up, above the buttons. */
  upload?: ReactNode;
  /** The pincode is still being checked: there is no city yet, and Next would wrongly say it is unknown. */
  isWaiting: boolean;
  onNext: () => void;
  /** To the page before; left out on the first. */
  onBack?: () => void;
}

/** The posting form's button, with Back beside it and what stopped it said above. */
export function WizardFooter({ saveError, firstError, isReview, isEditing, isSaving, upload, isWaiting, onNext, onBack }: WizardFooterProps) {
  const c = useColors();
  const { width, fontScale } = useWindowDimensions();
  // With large text the keyboard leaves room for the field or this line, not both. The field says it too.
  const isTight = useKeyboardCover() > 0 && isCramped(width, fontScale);
  const problem = saveError || (isTight ? null : firstError);
  const label = saveError ? 'Try again' : isReview ? (isEditing ? 'Save changes' : 'Post listing') : 'Save and continue';
  return (
    <StickyAction>
      <View style={styles.footer}>
        {/* A step's first problem is announced already by Next; only a refusal is an alert here. */}
        {problem ? (
          <View style={styles.error}>
            <Icon name="warning" size={22} color={c.danger} />
            <Text style={[textStyles.labelSmall, styles.words, { color: c.danger }]} accessibilityRole={saveError ? 'alert' : undefined}>
              {problem}
            </Text>
          </View>
        ) : null}
        {upload}
        <View style={styles.buttons}>
          {onBack ? <Button label="Back" variant="secondary" onPress={onBack} disabled={isSaving} /> : null}
          <View style={styles.words}>
            <Button
              label={label}
              onPress={onNext}
              isLoading={isSaving}
              disabled={isSaving || isWaiting}
              accessibilityHint={isWaiting ? 'Waiting while the pincode is checked' : undefined}
            />
          </View>
        </View>
      </View>
    </StickyAction>
  );
}

const styles = StyleSheet.create({
  footer: { gap: 12 },
  error: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  words: { flex: 1 },
  buttons: { flexDirection: 'row', gap: 10 },
});
