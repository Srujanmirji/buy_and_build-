import { useEffect } from 'react';
import { AccessibilityInfo } from 'react-native';
import type { MyBuyerRequirement } from '@buybuild/contracts/types';
import { AskDialog, Overlay } from '@/features/reveals/AskDialog';
import { Button } from '@/features/ui/Button';
import { deleteWarning } from './requirementState';
import { describeFailure, useDeleteRequirement, useUpdateRequirement } from './useRequirements';

interface Props {
  requirement: MyBuyerRequirement;
  isVisible: boolean;
  onClose: () => void;
  /** It is gone: for a page that was only about it. */
  onDeleted?: () => void;
}

/** "Delete it for good?": what goes, what to do instead, and the way out (board DeleteRequirement). */
export function DeleteSheet({ requirement, isVisible, onClose, onDeleted }: Props) {
  const remove = useDeleteRequirement();
  const update = useUpdateRequirement();
  const isBusy = remove.isPending || update.isPending;
  const problem = remove.error
    ? describeFailure(remove.error, 'Could not delete your requirement.')
    : update.error
      ? describeFailure(update.error, 'Could not save your changes.')
      : '';

  useEffect(() => {
    if (problem) AccessibilityInfo.announceForAccessibility(problem);
  }, [problem]);

  // Held open while it works, so a failure is said where the question was asked.
  const close = () => {
    if (isBusy) return;
    remove.reset();
    update.reset();
    onClose();
  };

  return (
    <Overlay isVisible={isVisible} onClose={close}>
      <AskDialog
        title="Delete it for good?"
        message={deleteWarning(requirement)}
        problem={problem}
        onClose={close}
      >
        <Button
          label="Delete"
          accessibilityLabel="Delete for good"
          variant="destructive"
          isLoading={remove.isPending}
          disabled={isBusy}
          onPress={() => {
            update.reset();
            remove.mutate(requirement.id, {
              onSuccess: () => {
                onClose();
                onDeleted?.();
              },
            });
          }}
        />
        {/* Only an open one can still be closed. */}
        {requirement.status === 'open' ? (
          <Button
            label="Close it instead"
            variant="soft"
            isLoading={update.isPending}
            disabled={isBusy}
            onPress={() => {
              remove.reset();
              update.mutate(
                { id: requirement.id, patch: { status: 'closed' } },
                { onSuccess: onClose },
              );
            }}
          />
        ) : null}
        <Button label="Keep it" variant="secondary" disabled={isBusy} onPress={close} />
      </AskDialog>
    </Overlay>
  );
}
