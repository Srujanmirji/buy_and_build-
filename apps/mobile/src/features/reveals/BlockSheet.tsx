import { useEffect, useRef } from 'react';
import { router } from 'expo-router';
import { AccessibilityInfo, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useMutation } from '@tanstack/react-query';
import type { BlockRequest } from '@buybuild/contracts/types';
import { Button } from '@/features/ui/Button';
import { HousePanel } from '@/features/ui/HousePanel';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { StickyAction } from '@/features/ui/StickyAction';
import { TextLink } from '@/features/ui/TextLink';
import { pageEdge, radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { AskDialog, Overlay } from '@/features/ui/AskDialog';
import { blockRows } from './blockRows';
import { blockUser, unblockUser } from './blocks.client';
import { InfoRow } from './CardParts';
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
  /** The block went through; the page over it offers Unblock. */
  onBlocked?: () => void;
  onClose: (outcome: BlockOutcome) => void;
}

/**
 * Asks before a block in a dialog, then says it is done on a full page with
 * Unblock (boards BlockConfirm and Blocked), over whatever is up.
 *
 * The lists are refreshed only when this is left. Refreshing at once takes
 * away the card it was opened from, and this with it, Unblock and all.
 */
export function BlockSheet({
  isVisible,
  kind,
  request,
  whom,
  onBlocked,
  onClose,
}: BlockSheetProps) {
  const refreshLists = useRefreshAfterBlock();
  const isStale = useRef(false);
  const refresh = () => {
    isStale.current = false;
    void refreshLists();
  };
  const block = useMutation({
    mutationFn: blockUser,
    onSuccess: (person) => {
      isStale.current = true;
      AccessibilityInfo.announceForAccessibility(`Blocked ${whom}`);
      onBlocked?.();
    },
  });
  const unblock = useMutation({ mutationFn: unblockUser });
  const { reset: resetBlock } = block;
  const { reset: resetUnblock } = unblock;

  // Each opening asks afresh. Not on closing, which would flip the words while it fades away.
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

  const seeAll = () => {
    // Not 'blocked': the page under this would go back, on top of the move made here.
    leave('undone');
    router.dismissTo('/(properties)/(account)/blocked', { withAnchor: true });
  };
  const unblockNow = () => {
    if (person) unblock.mutate(person.id, { onSuccess: () => leave('undone') });
  };

  return (
    <Overlay isVisible={isVisible} onClose={close}>
      {person ? (
        <BlockedView
          kind={kind}
          whom={whom}
          problem={unblock.error?.message}
          isUnblocking={unblock.isPending}
          onUnblock={unblockNow}
          onSeeAll={seeAll}
          onClose={close}
        />
      ) : (
        <AskDialog
          title={`Block ${whom}?`}
          message={blockRows(kind)
            .map((row) => row.text)
            .join(' ')}
          problem={block.error?.message}
          onClose={close}
        >
          <Button
            label="Block"
            variant="destructive"
            isLoading={block.isPending}
            onPress={() => block.mutate(request)}
          />
          <Button label="Cancel" variant="secondary" onPress={close} disabled={block.isPending} />
        </AskDialog>
      )}
    </Overlay>
  );
}

/** Done (board Blocked): what it changed, and the way back while it is fresh. */
function BlockedView({
  kind,
  whom,
  problem,
  isUnblocking,
  onUnblock,
  onSeeAll,
  onClose,
}: {
  kind: BlockSheetProps['kind'];
  whom: string;
  problem?: string;
  isUnblocking: boolean;
  onUnblock: () => void;
  onSeeAll: () => void;
  onClose: () => void;
}) {
  const c = useColors();
  const name = `${whom.charAt(0).toUpperCase()}${whom.slice(1)}`;
  return (
    <View style={[styles.page, { backgroundColor: c.surface }]} accessibilityViewIsModal>
      <ScreenHeader leading="back" title="Block" onLeading={onClose} isPinned />
      <ScrollView contentContainerStyle={styles.content}>
        <HousePanel look="danger" icon="block" title={`${name} is blocked`} />
        <View style={[styles.card, { backgroundColor: c.page }]}>
          {blockRows(kind).map((row) => (
            <InfoRow key={row.text} icon={row.icon} title={row.text} />
          ))}
        </View>
        <SectionTitle title="Changed your mind?" />
        <View style={[styles.card, { backgroundColor: c.page }]}>
          <InfoRow icon="user" isTinted title={name} note="Blocked today">
            <Button
              label="Unblock"
              variant="soft"
              size="small"
              isLoading={isUnblocking}
              onPress={onUnblock}
            />
          </InfoRow>
          {problem ? (
            <Text style={[textStyles.body, { color: c.danger }]} accessibilityRole="alert">
              {problem}
            </Text>
          ) : null}
          {/* Other sections' sheets stand over their own tabs, where this address is another one. */}
          {kind === 'listing' ? (
            <TextLink label="See everyone you blocked" onPress={onSeeAll} />
          ) : null}
        </View>
      </ScrollView>
      <StickyAction>
        <Button
          label={kind === 'listing' ? 'Back to homes' : 'Done'}
          onPress={onClose}
          disabled={isUnblocking}
        />
      </StickyAction>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  content: { paddingHorizontal: pageEdge, paddingBottom: 24, gap: 12 },
  card: {
    paddingHorizontal: 14,
    paddingVertical: 4,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
});
