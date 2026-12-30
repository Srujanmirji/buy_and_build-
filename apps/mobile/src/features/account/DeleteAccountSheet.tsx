import { router, useSegments, type Href } from 'expo-router';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import type { AccountDeletionBlocker } from '@buybuild/contracts/types';
import { CodeBoxes } from '@/features/auth/CodeBoxes';
import { MATERIALS_ORDERING } from '@/features/marketplace/materialsOrdering';
import { isPushAvailable } from '@/features/notifications/pushDevice';
import { ownListPath } from '@/features/navigation/sections';
import { formatPhone } from '@/features/reveals/contactState';
import { Button } from '@/features/ui/Button';
import { Icon, type IconName } from '@/features/ui/Icon';
import { Sheet } from '@/features/ui/Sheet';
import { TextLink } from '@/features/ui/TextLink';
import { useAnnounce } from '@/lib/useAnnounce';
import { useColors } from '@/lib/useColors';
import { radius, textStyles } from '@/lib/theme';
import { IconRow } from './IconRow';
import { NoteCard } from './NoteCard';
import { isCramped } from './layoutRules';
import { NoteLine } from './NoteLine';
import { RowCard } from './RowCard';
import { DELETION_FINAL, DELETION_GROUPS } from './accountDeletionCopy';
import { useAccountDeletion } from './useAccountDeletion';
import { confirmWhy } from './accountDeletionFlow';

/** The picture beside Erased, Taken down and Kept, in that order. */
const GROUP_ICONS: readonly IconName[] = ['trash', 'home', 'receipt'];
const BLOCKERS: Readonly<
  Record<AccountDeletionBlocker['kind'], { icon: IconName; title: string }>
> = {
  open_order: { icon: 'lorry', title: 'An order is still open' },
  membership: { icon: 'star', title: 'Premium is still on' },
  seller_balance: { icon: 'rupee', title: 'Money is due on your shop' },
  agent_balance: { icon: 'rupee', title: 'Rewards are still yours' },
};
const TITLES = {
  checking: 'Delete your account?',
  check_failed: 'Delete your account?',
  explain: 'Delete your account?',
  code: 'Enter the code',
  blocked: 'Finish these first',
};

interface DeleteAccountSheetProps {
  isVisible: boolean;
  /** The account's own number, E.164. The code only ever goes here. */
  phone: string;
  onClose: () => void;
  /** Called once the server has deleted the account. */
  onDeleted: () => void;
}

/**
 * Account › Delete account. App Review 5.1.1(v) and Google Play
 * both require it in the app.
 *
 * Explain, then confirm with a code texted to the account's own number. What
 * blocks deletion (an order on its way, money still owed) is asked first, so
 * nobody is sent a code for a deletion the server would refuse.
 *
 * Mounted only while open, so every opening starts from the explanation.
 */
export function DeleteAccountSheet({
  isVisible,
  phone,
  onClose,
  onDeleted,
}: DeleteAccountSheetProps) {
  const c = useColors();
  const flow = useAccountDeletion(phone, onDeleted);
  const segments = useSegments();
  const { width, fontScale } = useWindowDimensions();
  const { stage, error, isBusy } = flow;
  useAnnounce(stage === 'check_failed' ? (flow.checkError ?? '') : error);

  // By the buttons, not under the long explanation, where it could be off the screen.
  const problem =
    error !== '' ? (
      <Text
        style={[textStyles.body, { color: c.danger }]}
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
      >
        {error}
      </Text>
    ) : null;

  const leaveTo = (href: Href) => {
    onClose();
    router.push(href);
  };
  const keep = (
    <Button label="Keep my account" variant="secondary" disabled={isBusy} onPress={onClose} />
  );
  const footers = {
    explain: (
      <>
        <Button
          label="Send code"
          accessibilityLabel={`Text a code to ${formatPhone(phone)}`}
          variant="destructive"
          isLoading={flow.isSending}
          onPress={flow.sendCode}
        />
        {keep}
        {__DEV__ ? (
          <Button
            label="Delete without a code (development)"
            variant="secondary"
            isLoading={flow.isDeleting}
            onPress={flow.deleteInDevelopment}
          />
        ) : null}
      </>
    ),
    code: (
      <>
        {flow.canConfirm ? null : (
          <Text style={[textStyles.note, styles.centre, { color: c.muted }]}>
            {confirmWhy(flow.code)}
          </Text>
        )}
        <Button
          label="Delete my account"
          variant="destructive"
          disabled={!flow.canConfirm}
          accessibilityHint={confirmWhy(flow.code) || undefined}
          isLoading={flow.isDeleting}
          onPress={flow.confirm}
        />
        {keep}
      </>
    ),
    blocked: (
      <>
        <Button label="Keep my account" onPress={onClose} />
        <Button
          label="Get help"
          variant="secondary"
          onPress={() => leaveTo(ownListPath(segments, '/support'))}
        />
      </>
    ),
    checking: null,
    check_failed: null,
  };
  const buttons = footers[stage];
  const actions = buttons ? (
    <View style={styles.footer}>
      {problem}
      {buttons}
    </View>
  ) : null;
  // With large text pinned buttons leave nothing above them to scroll, so they scroll with the rest.
  const isPinned = !isCramped(width, fontScale);

  return (
    <Sheet
      isVisible={isVisible}
      title={TITLES[stage]}
      onClose={isBusy ? () => {} : onClose}
      footer={isPinned ? (actions ?? undefined) : undefined}
    >
      {stage === 'checking' ? (
        <View
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel="Checking your account"
          style={[styles.loading, { backgroundColor: c.raised }]}
        />
      ) : null}

      {stage === 'check_failed' ? (
        <View style={styles.block}>
          <Text
            style={[textStyles.body, { color: c.danger }]}
            accessibilityRole="alert"
            accessibilityLiveRegion="polite"
          >
            {flow.checkError}
          </Text>
          <Button label="Try again" variant="secondary" onPress={flow.retryCheck} />
        </View>
      ) : null}

      {stage === 'blocked' ? (
        <View style={styles.block}>
          <Text style={[textStyles.body, { color: c.ink }]}>
            You cannot delete your account yet.
          </Text>
          {flow.blockers.map((blocker) => (
            <View key={blocker.kind} style={[styles.blocker, { backgroundColor: c.page }]}>
              <View style={[styles.blockerIcon, { backgroundColor: c.dangerPale }]}>
                <Icon name={BLOCKERS[blocker.kind].icon} color={c.ink} />
              </View>
              <View style={styles.blockerWords}>
                <Text style={[textStyles.rowTitle, { color: c.ink }]}>
                  {BLOCKERS[blocker.kind].title}
                </Text>
                <Text style={[textStyles.body, { color: c.muted }]}>{blocker.message}</Text>
                {blocker.kind === 'membership' ? (
                  <View style={styles.blockerAction}>
                    <Button
                      label="Open Premium"
                      variant="soft"
                      size="small"
                      onPress={() => leaveTo('/premium')}
                    />
                  </View>
                ) : blocker.kind === 'open_order' && MATERIALS_ORDERING ? (
                  <View style={styles.blockerAction}>
                    <Button
                      label="See orders"
                      variant="soft"
                      size="small"
                      onPress={() => leaveTo('/orders')}
                    />
                  </View>
                ) : null}
              </View>
            </View>
          ))}
          <Text style={[textStyles.note, styles.centre, { color: c.muted }]}>
            When this is done, come back here to delete.
          </Text>
        </View>
      ) : null}

      {stage === 'explain' ? (
        <Explanation phone={phone} onNotifications={() => leaveTo('/notification-settings')} />
      ) : null}

      {stage === 'code' ? (
        <View style={styles.block}>
          <NoteLine icon="message" text={`We sent a code to ${formatPhone(phone)}`} isLive />
          <View style={styles.code}>
            <Text style={[textStyles.labelSmall, { color: c.ink }]}>6-digit code</Text>
            <CodeBoxes
              code={flow.code}
              refused=""
              onChange={flow.setCode}
              onClearRefused={() => undefined}
            />
          </View>
          {flow.resendIn > 0 ? (
            <Text
              style={[textStyles.note, { color: c.muted }]}
            >{`Send a new code in ${flow.resendIn} seconds`}</Text>
          ) : (
            <TextLink label="Send a new code" onPress={flow.sendCode} isDisabled={isBusy} />
          )}
          <NoteCard
            icon="warning"
            tone="danger"
            title="This is the last step"
            message="When you tap Delete, your account and listings are gone at once. We cannot bring them back."
          />
        </View>
      ) : null}
      {isPinned ? null : actions}
    </Sheet>
  );
}

function Explanation({ phone, onNotifications }: { phone: string; onNotifications: () => void }) {
  const c = useColors();
  return (
    <View style={styles.block}>
      <Text style={[textStyles.label, { color: c.danger }]} accessibilityRole="header">
        This cannot be undone. It happens at once.
      </Text>
      <View style={[styles.groups, { backgroundColor: c.page }]}>
        {DELETION_GROUPS.map((group, index) => (
          <View
            key={group.heading}
            style={[styles.group, index > 0 && [styles.line, { borderTopColor: c.line }]]}
          >
            <View style={[styles.circle, { backgroundColor: c.tint }]}>
              <Icon name={GROUP_ICONS[index] ?? 'document'} color={c.ink} />
            </View>
            <View style={styles.words}>
              <Text style={[textStyles.rowTitle, { color: c.ink }]} accessibilityRole="header">
                {group.heading}
              </Text>
              <Text style={[textStyles.body, { color: c.muted }]}>{group.text}</Text>
            </View>
          </View>
        ))}
      </View>
      <Text style={[textStyles.body, { color: c.ink }]}>{DELETION_FINAL}</Text>
      {isPushAvailable ? (
        <RowCard>
          <IconRow
            icon="bellOff"
            title="Only want fewer messages?"
            detail="Change them in Notification settings"
            onPress={onNotifications}
          />
        </RowCard>
      ) : null}
      <Text
        style={[textStyles.note, styles.centre, { color: c.muted }]}
      >{`To go on, we text a code to ${formatPhone(phone)}.`}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: 12 },
  blocker: {
    flexDirection: 'row',
    gap: 12,
    padding: 14,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  blockerIcon: {
    width: 42,
    height: 42,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  blockerWords: { flex: 1, minWidth: 0, gap: 2 },
  blockerAction: { marginTop: 8, alignItems: 'flex-start' },
  loading: { width: '60%', height: 18, borderRadius: radius.pill },
  groups: { paddingHorizontal: 14, borderRadius: radius.card, borderCurve: 'continuous' },
  group: { flexDirection: 'row', gap: 12, paddingVertical: 14 },
  line: { borderTopWidth: 1 },
  circle: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
  },
  words: { flex: 1, minWidth: 0, gap: 2 },
  code: { gap: 8 },
  centre: { textAlign: 'center' },
  footer: { gap: 10 },
});
