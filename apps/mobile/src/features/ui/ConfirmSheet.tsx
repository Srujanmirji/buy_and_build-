import { useEffect, type ReactNode } from 'react';
import { AccessibilityInfo, Keyboard } from 'react-native';
import { AskDialog, Overlay } from '@/features/ui/AskDialog';
import { Button } from '@/features/ui/Button';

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
  /** The way out first, as the main button, where the board draws it so: "Keep order". */
  isKeepFirst?: boolean;
  /** Working: the sheet cannot be closed until it is done. */
  isLoading?: boolean;
  /** Why the last try failed; the sheet stays open for another. */
  error?: string;
  /** Above the message: the thing being acted on. */
  children?: ReactNode;
  /** A milder way out, between the two buttons: "Pause instead". */
  other?: ReactNode;
}

const stay = () => {};

/**
 * "Are you sure?", in place of a system alert: a card in the middle of the
 * screen. It may be rendered anywhere, beside an open `Sheet` or inside it, and
 * shows on top.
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
  isKeepFirst = false,
  isLoading = false,
  error,
  children,
  other,
}: ConfirmSheetProps) {
  const close = isLoading ? stay : onClose;
  const confirm = (
    <Button
      label={confirmLabel}
      variant={isDestructive ? 'destructive' : 'primary'}
      onPress={onConfirm}
      isLoading={isLoading}
    />
  );
  const cancel = (
    <Button
      label={cancelLabel}
      variant={isKeepFirst ? 'primary' : 'secondary'}
      onPress={onClose}
      disabled={isLoading}
    />
  );

  // Otherwise the keyboard covers half the question.
  useEffect(() => {
    if (isVisible) Keyboard.dismiss();
  }, [isVisible]);

  // Android reads the dialog's live region itself.
  useEffect(() => {
    if (process.env.EXPO_OS === 'ios' && isVisible && error)
      AccessibilityInfo.announceForAccessibility(error);
  }, [isVisible, error]);

  return (
    <Overlay isVisible={isVisible} onClose={close}>
      <AskDialog title={title} message={message} about={children} problem={error} onClose={close}>
        {isKeepFirst ? cancel : confirm}
        {other}
        {isKeepFirst ? confirm : cancel}
      </AskDialog>
    </Overlay>
  );
}
