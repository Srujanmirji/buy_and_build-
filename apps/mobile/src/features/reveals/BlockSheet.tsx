import { useEffect, useRef } from 'react';
import { AccessibilityInfo, StyleSheet, Text, View } from 'react-native';
import { useMutation } from '@tanstack/react-query';
import type { BlockRequest } from '@buybuild/contracts/types';
import { Button } from '@/features/ui/Button';
import { Icon } from '@/features/ui/Icon';
import { Sheet } from '@/features/ui/Sheet';
import { toneColors, type SectionTone } from '@/features/ui/tone';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { blockRows } from './blockRows';
import { blockUser, unblockUser } from './blocks.client';
import type { BlockableSubject } from './reportSubjects';
import { useRefreshAfterBlock } from './useBlocks';

/** How the sheet was left, so the page under it can close too, or stay. */
export type BlockOutcome = 'cancelled' | 'blocked' | 'undone';

export interface BlockSheetProps {
  isVisible: boolean;
  kind: BlockableSubject['kind'] | 'lead';
  request: BlockRequest;
  /** Completes "Block …?": "Imran S.", "this business". */
  whom: string;
  /** The block went through; the sheet stays up with Undo. */
  onBlocked?: () => void;
  onClose: (outcome: BlockOutcome) => void;
}

/**
 * Asks before a block, then says it is done and offers Undo (boards
 * BlockConfirm and Blocked), in one sheet over whatever is up.
 *
 * The lists are refreshed only when the sheet is left. Refreshing at once takes
 * away the card it was opened from, and the sheet with it, Undo and all.
 */
export function BlockSheet({ isVisible, kind, request, whom, onBlocked, onClose }: BlockSheetProps) {
  const refreshLists = useRefreshAfterBlock();
  const tone: SectionTone = kind === 'provider' ? 'services' : 'properties';
  const isStale = useRef(false);
  const refresh = () => {
    isStale.current = false;
    void refreshLists();
  };
  const block = useMutation({
    mutationFn: blockUser,
    onSuccess: (person) => {
      isStale.current = true;
      AccessibilityInfo.announceForAccessibility(`Blocked ${person.label}`);
      onBlocked?.();
    },
  });
  const unblock = useMutation({ mutationFn: unblockUser });
  const { reset: resetBlock } = block;
  const { reset: resetUnblock } = unblock;

  // Each opening asks afresh. Not on closing, which would flip the words while the sheet slides away.
  useEffect(() => {
    if (!isVisible) return;
    resetBlock();
    resetUnblock();
  }, [isVisible, resetBlock, resetUnblock]);
  // Taken off the screen with a block still unsaid to the lists.
  useEffect(
    () => () => {
      if (isStale.current) refresh();
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- on unmount only; the query client never changes
    [],
  );

  const person = block.data;
  const leave = (outcome: BlockOutcome) => {
    if (person) refresh();
    onClose(outcome);
  };
  const close = () => {
    if (!block.isPending && !unblock.isPending) leave(person ? 'blocked' : 'cancelled');
  };

  return (
    <Sheet
      isOverlay
      isVisible={isVisible}
      title={person ? `Blocked ${person.label}` : `Block ${whom}?`}
      onClose={close}
      footer={
        <View style={styles.buttons}>
          <Problem message={(person ? unblock.error : block.error)?.message} />
          {person ? (
            <>
              <Button label="OK" onPress={close} disabled={unblock.isPending} />
              <Button
                label="Undo"
                variant="secondary"
                isLoading={unblock.isPending}
                onPress={() => unblock.mutate(person.id, { onSuccess: () => leave('undone') })}
              />
            </>
          ) : (
            <>
              <Button label="Block" variant="destructive" isLoading={block.isPending} onPress={() => block.mutate(request)} />
              <Button label="Cancel" variant="quiet" onPress={close} disabled={block.isPending} />
            </>
          )}
        </View>
      }
    >
      {person ? <Done tone={tone} /> : <Effects kind={kind} tone={tone} />}
    </Sheet>
  );
}

function Effects({ kind, tone }: { kind: BlockSheetProps['kind']; tone: SectionTone }) {
  const c = useColors();
  return (
    <View>
      {blockRows(kind).map((row, index) => (
        <View key={row.text} style={[styles.row, index > 0 && [styles.rule, { borderColor: c.line }]]}>
          <View style={[styles.plate, { backgroundColor: toneColors(tone).pale }]}>
            <Icon name={row.icon} size={22} color={c.ink} />
          </View>
          <Text style={[textStyles.label, styles.words, { color: c.ink }]}>{row.text}</Text>
        </View>
      ))}
    </View>
  );
}

function Done({ tone }: { tone: SectionTone }) {
  const c = useColors();
  return (
    <View style={[styles.done, { backgroundColor: toneColors(tone).pale }]}>
      <View style={[styles.stamp, { backgroundColor: c.page }]}>
        <Icon name="block" size={34} color={c.ink} />
      </View>
      <Text style={[textStyles.label, styles.words, { color: c.ink }]}>
        They are not told. You can unblock them in Account.
      </Text>
    </View>
  );
}

function Problem({ message }: { message?: string }) {
  const c = useColors();
  return message ? (
    <Text style={[textStyles.note, { color: c.danger }]} accessibilityRole="alert">
      {message}
    </Text>
  ) : null;
}

const styles = StyleSheet.create({
  buttons: { gap: 10 },
  row: { paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 14 },
  rule: { borderTopWidth: 1 },
  plate: { width: 44, height: 44, borderRadius: radius.control, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center' },
  words: { flex: 1 },
  done: { padding: 18, borderRadius: radius.card, borderCurve: 'continuous', flexDirection: 'row', alignItems: 'center', gap: 16 },
  stamp: { width: 64, height: 64, borderRadius: radius.bar, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center' },
});
