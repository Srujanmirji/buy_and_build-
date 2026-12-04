import { Alert } from 'react-native';
import type { BlockedPerson } from '@buybuild/contracts/types';

/**
 * The system alert before a block, and after it with Undo. Two buttons each,
 * so Android's dialog (three at most) and iPhone's read the same.
 */
export function confirmBlock(whom: string, onConfirm: () => void): void {
  Alert.alert(
    `Block ${whom}?`,
    'They won’t be able to reveal your number or send you enquiries, and their leads leave your Leads. They are not told, and nothing is deleted. You can unblock them in Account.',
    [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Block', style: 'destructive', onPress: onConfirm },
    ],
  );
}

export function announceBlocked(block: BlockedPerson, onUndo: () => void): void {
  Alert.alert(`Blocked ${block.label}`, 'They are not told. You can unblock them in Account.', [
    { text: 'Undo', onPress: onUndo },
    { text: 'OK', style: 'cancel' },
  ]);
}
