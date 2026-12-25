import { useEffect, type ReactNode } from 'react';
import { AccessibilityInfo, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Button } from '@/features/ui/Button';
import { Sheet } from '@/features/ui/Sheet';
import { textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

export interface ConfirmSheetProps {
  isVisible: boolean;
  /** The question: "Delete this listing?". */
  title: string;
  /** What happens if they say yes. */
  message: string;
  confirmLabel: string;
  onConfirm: () => void;
  onClose: () => void;
  cancelLabel?: string;
  /** Red confirm button, for what cannot be undone. */
  isDestructive?: boolean;
  /** Working: the sheet cannot be closed until it is done. */
  isLoading?: boolean;
  /** Why the last try failed; the sheet stays open for another. */
  error?: string;
  /** Above the message: the thing being acted on. */
  children?: ReactNode;
}

const stay = () => {};
/** Two of these and the gap fit a 320 wide phone; larger text asks for more and they stack. */
const BUTTON_BASIS = 128;

/**
 * "Are you sure?", in place of a system alert. It may be rendered anywhere,
 * beside an open `Sheet` or inside it, and shows on top.
 */
export function ConfirmSheet({
  isVisible,
  title,
  message,
  confirmLabel,
  onConfirm,
  onClose,
  cancelLabel = 'Cancel',
  isDestructive = false,
  isLoading = false,
  error,
  children,
}: ConfirmSheetProps) {
  const c = useColors();
  const { fontScale } = useWindowDimensions();
  const button = [styles.button, { flexBasis: BUTTON_BASIS * fontScale }];

  useEffect(() => {
    if (isVisible && error) AccessibilityInfo.announceForAccessibility(error);
  }, [isVisible, error]);

  const footer = (
    <View style={styles.footer}>
      {error ? (
        <Text style={[textStyles.note, { color: c.danger }]} accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
      <View style={styles.buttons}>
        <View style={button}>
          <Button label={cancelLabel} variant="quiet" onPress={onClose} disabled={isLoading} />
        </View>
        <View style={button}>
          <Button
            label={confirmLabel}
            variant={isDestructive ? 'destructive' : 'primary'}
            onPress={onConfirm}
            isLoading={isLoading}
          />
        </View>
      </View>
    </View>
  );

  return (
    <Sheet
      isOverlay
      isVisible={isVisible}
      title={title}
      onClose={isLoading ? stay : onClose}
      footer={footer}
    >
      {children}
      <Text style={[textStyles.body, { color: c.ink }]}>{message}</Text>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  footer: { gap: 12, paddingTop: 8 },
  // Side by side, and one under the other when large text leaves no room.
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  // Never wider than the sheet, however large the text makes the basis.
  button: { flexGrow: 1, maxWidth: '100%' },
});
