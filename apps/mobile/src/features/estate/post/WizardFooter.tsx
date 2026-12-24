import { StyleSheet, Text, View } from 'react-native';
import { Button } from '@/features/ui/Button';
import { StickyAction } from '@/features/ui/StickyAction';
import { textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

interface WizardFooterProps {
  /** A refused save or post. */
  saveError: string;
  /** The step's first problem, which may be scrolled out of sight. */
  firstError: string | null;
  isReview: boolean;
  isEditing: boolean;
  isSaving: boolean;
  /** The pincode is still being checked: there is no city yet, and Next would wrongly say it is unknown. */
  isWaiting: boolean;
  onNext: () => void;
}

/** The posting form's one button, with what stopped it said above it. */
export function WizardFooter({ saveError, firstError, isReview, isEditing, isSaving, isWaiting, onNext }: WizardFooterProps) {
  const c = useColors();
  const label = saveError ? 'Try again' : isReview ? (isEditing ? 'Save changes' : 'Post listing') : 'Save and continue';
  return (
    <StickyAction>
      <View style={styles.footer}>
        {saveError ? (
          <Text style={[textStyles.body, { color: c.danger }]} accessibilityRole="alert">
            {saveError}
          </Text>
        ) : null}
        {/* Announced already by Next. */}
        {firstError && !saveError ? <Text style={[textStyles.body, { color: c.danger }]}>{firstError}</Text> : null}
        <Button
          label={label}
          onPress={onNext}
          isLoading={isSaving}
          disabled={isSaving || isWaiting}
          accessibilityHint={isWaiting ? 'Waiting while the pincode is checked' : undefined}
        />
      </View>
    </StickyAction>
  );
}

const styles = StyleSheet.create({
  footer: { gap: 12 },
});
