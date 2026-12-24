import { useCallback, useState, type ReactNode } from 'react';
import { router, useFocusEffect, useSegments, type Href } from 'expo-router';
import { AccessibilityInfo, Linking, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { SessionUser } from '@buybuild/contracts/types';
import { AccountGuest } from '@/features/account/AccountGuest';
import { DeleteAccountSheet } from '@/features/account/DeleteAccountSheet';
import { EditProfileSheet } from '@/features/account/EditProfileSheet';
import { LEGAL_PAGES, OPENS_IN_BROWSER, openSitePage } from '@/features/account/legalLinks';
import { useProfile } from '@/features/account/useProfile';
import { MATERIALS_ORDERING } from '@/features/marketplace/materialsOrdering';
import { accountPath, isTabShown } from '@/features/navigation/sections';
import { PAGE_END, useTabBarSpace } from '@/features/navigation/tabBarSpace';
import { usePush } from '@/features/notifications/PushProvider';
import { isPushAvailable } from '@/features/notifications/pushDevice';
import { useUnreadCount } from '@/features/notifications/useNotifications';
import { usePremiumAccess } from '@/features/premium/useMembership';
import { BlockedPeople } from '@/features/reveals/BlockedPeople';
import { formatPhone } from '@/features/reveals/contactState';
import { RevealedNumbers } from '@/features/reveals/RevealedNumbers';
import { SessionUnchecked } from '@/features/session/SessionUnchecked';
import { Button } from '@/features/ui/Button';
import { DisclosureRow } from '@/features/ui/DisclosureRow';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { TextLink } from '@/features/ui/TextLink';
import { ToggleRow } from '@/features/ui/ToggleRow';
import { isOffline } from '@/lib/network';
import { useSession } from '@/lib/sessionContext';
import { colors, displayMaxScale, pageEdge, textStyles } from '@/lib/theme';

/**
 * Account, the same screen in every section's Account tab.
 *
 * Signed out it stays a tab: a Sign in button and the legal links, never a
 * redirect, so Close on sign-in has somewhere to come back to and the privacy
 * policy is one tap away for anyone (App Review 5.1.1(i) and (v)).
 *
 * Signed in: the design's page down to Delete account, then what the app does
 * that the design does not draw.
 *
 * No WhatsApp toggle, on purpose: nothing sends WhatsApp yet, so the app does
 * not repeat a promise the product does not keep.
 */
export default function Account() {
  const tabSpace = useTabBarSpace();
  const { user, isRestoring, uncheckedReason, signOut } = useSession();
  const { top } = useSafeAreaInsets();
  const segments = useSegments();
  // Said until the person leaves this tab, so a later sign-out does not say it again.
  const [isDeleted, setIsDeleted] = useState(false);
  useFocusEffect(useCallback(() => () => setIsDeleted(false), []));

  // Starts under the status bar, so nothing scrolls behind the clock.
  const page = {
    style: { marginTop: top },
    contentInsetAdjustmentBehavior: 'automatic' as const,
    contentContainerStyle: [styles.page, { paddingBottom: PAGE_END + tabSpace }],
  };

  if (isRestoring) {
    return (
      <ScrollView keyboardShouldPersistTaps="handled" {...page}>
        <LoadingSkeleton label="Loading your account" variant="row" count={2} />
      </ScrollView>
    );
  }

  if (uncheckedReason !== null) {
    return (
      <ScrollView keyboardShouldPersistTaps="handled" {...page}>
        <View style={styles.unchecked}>
          <SessionUnchecked />
        </View>
        <Legal />
      </ScrollView>
    );
  }

  if (!user) {
    return (
      <ScrollView keyboardShouldPersistTaps="handled" {...page}>
        <AccountGuest
          title={isDeleted ? 'Your account has been deleted' : 'Sign in to\nyour account'}
          message={
            isDeleted
              ? 'You are signed out. You can still browse homes, materials and services.'
              : 'You do not need one to browse homes,\nmaterials and services.'
          }
          onSignIn={() => router.push(`/auth?next=${encodeURIComponent(accountPath(segments))}`)}
        />
        <Legal />
      </ScrollView>
    );
  }

  // Sign out leaves the person on this tab, now signed out: browsing goes on.
  const leave = () => void signOut();

  return (
    <ScrollView keyboardShouldPersistTaps="handled" {...page}>
      <Profile user={user} />

      <View style={styles.activity}>
        <Row label="My listings" size="large" href="/sell/listings" />
        <Row label="Leads" size="large" href="/sell/leads" />
        <Row label="Saved" size="large" href="/saved" />
        <Row label="My requirements" size="large" href="/requirements" />
        {isTabShown('(interests)', { isOrdering: MATERIALS_ORDERING }) ? (
          <Row label="Service interests" size="large" href="/interests" />
        ) : null}
      </View>

      <View style={styles.section}>
        <RevealedNumbers userId={user.id} />
      </View>

      <Section title="Settings">
        {isPushAvailable ? <PushSwitch /> : null}
        <PremiumRow userId={user.id} />
        <BlockedPeople />
      </Section>

      <Section title="Help and legal" detail={IN_BROWSER}>
        <Row label="Help and support" onPress={() => openSitePage('/support')} />
        <LegalRows />
      </Section>

      <View style={styles.section}>
        <Button label="Sign out" variant="secondary" onPress={leave} />
      </View>

      {/* Every session is already revoked on the server; `leave` forgets the
          token and everything cached on the phone. */}
      <DeleteAccount
        phone={user.phone}
        onDeleted={() => {
          setIsDeleted(true);
          AccessibilityInfo.announceForAccessibility('Your account has been deleted');
          leave();
        }}
      />

      {/* Not in the design: what the app also does, below everything it draws. */}
      <Section title="More">
        <InboxRow userId={user.id} />
        {isTabShown('(orders)', { isOrdering: MATERIALS_ORDERING }) ? <Row label="Orders" detail="Building materials" href="/orders" /> : null}
        {/* No in-app preferences API: the phone's own settings hold them. */}
        {isPushAvailable ? (
          <Row label="Notification settings" detail="Opens Settings" onPress={() => void Linking.openSettings()} />
        ) : null}
        <Row label="Sell materials" detail={OPENS_IN_BROWSER} onPress={() => openSitePage('/seller')} />
        <Row label="What deleting your account does" detail={OPENS_IN_BROWSER} onPress={() => openSitePage('/delete-account')} />
      </Section>
    </ScrollView>
  );
}

const IN_BROWSER = 'These open in your browser';

/** Its own component so that signing out, however it happens, closes the sheet for good. */
function DeleteAccount({ phone, onDeleted }: { phone: string; onDeleted: () => void }) {
  const [isOpen, setIsOpen] = useState(false);
  const close = () => setIsOpen(false);

  return (
    <View style={styles.remove}>
      <TextLink label="Delete account" variant="danger" onPress={() => setIsOpen(true)} />
      {isOpen ? (
        <DeleteAccountSheet
          isVisible
          phone={phone}
          onClose={close}
          onDeleted={() => {
            close();
            onDeleted();
          }}
        />
      ) : null}
    </View>
  );
}

/**
 * Name and number, from the session until `/v1/auth/me` answers. Without an
 * answer they still show, and a line says why they can't be edited.
 */
function Profile({ user }: { user: SessionUser }) {
  const profile = useProfile(user.id);
  const [isEditing, setIsEditing] = useState(false);
  const { data, error } = profile;

  return (
    <View>
      <Text style={[textStyles.display, { color: colors.ink }]} maxFontSizeMultiplier={displayMaxScale} accessibilityRole="header">
        {(data ?? user).fullName || 'Add your name'}
      </Text>
      <View style={styles.contact}>
        <Text style={[textStyles.body, styles.phone, { color: colors.muted }]}>{formatPhone(user.phone)}</Text>
        <TextLink label="Edit profile" onPress={() => setIsEditing(true)} isDisabled={!data} />
      </View>
      {error && !data ? (
        <View>
          <Text style={[textStyles.body, { color: colors.danger }]} accessibilityRole="alert" accessibilityLiveRegion="polite">
            {isOffline(error) ? 'You’re offline. Editing your details needs a connection.' : `Couldn’t load your profile. ${error.message}`}
          </Text>
          <TextLink label="Try again" onPress={() => void profile.refetch()} />
        </View>
      ) : null}
      {/* Keyed by account, so one person's edits never open for another. */}
      {isEditing && data ? <EditProfileSheet key={data.id} profile={data} onClose={() => setIsEditing(false)} /> : null}
    </View>
  );
}

function Section({ title, detail, children }: { title: string; detail?: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <SectionTitle title={title} variant="group" detail={detail} />
      <View style={styles.rows}>{children}</View>
    </View>
  );
}

/** Premium, only while something is on sale or the account already pays (see showsPremium). */
function PremiumRow({ userId }: { userId: string }) {
  const { isVisible } = usePremiumAccess(userId);
  return isVisible ? <Row label="Premium" detail="More owner numbers each month" href="/premium" /> : null;
}

/** The inbox and how much of it is new, inside this section's Account so Back returns here. */
function InboxRow({ userId }: { userId: string }) {
  const unreadCount = useUnreadCount(userId);
  return <Row label="Notifications" detail={unreadCount > 0 ? `${unreadCount} unread` : undefined} href="/inbox" />;
}

/** One row: a screen in the app (`href`) or something outside it (`onPress`). */
function Row({
  label,
  detail,
  size,
  href,
  onPress,
}: {
  label: string;
  detail?: string;
  size?: 'large';
  href?: Href;
  onPress?: () => void;
}) {
  return (
    <DisclosureRow
      title={label}
      subtitle={detail}
      size={size}
      role={href ? 'button' : 'link'}
      // The heading over these rows says it once; a screen reader hears each row alone.
      accessibilityHint={href || detail ? undefined : OPENS_IN_BROWSER}
      onPress={() => (href ? router.push(href) : onPress?.())}
    />
  );
}

/**
 * The in-app opt-out (App Review 4.5.4; HIG, Managing notifications). Off tells
 * the server first, so a switch that says off never still gets pushes. When
 * the phone has refused, turning it on can only open Settings, and says so.
 */
function PushSwitch() {
  const push = usePush();
  const [isSaving, setIsSaving] = useState(false);
  // Shown while saving, so the switch doesn't flip back until the answer is in.
  const [pending, setPending] = useState<boolean | null>(null);
  const [error, setError] = useState('');
  const detail = push.isEnabled ? 'On for this phone' : push.isBlocked ? 'Off in your phone’s Settings' : 'Off';

  const toggle = async (isOn: boolean) => {
    setError('');
    setIsSaving(true);
    try {
      setPending(isOn);
      await push.setEnabled(isOn);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Could not change notifications. Try again.';
      setError(message);
      // The switch snaps back; VoiceOver has no live regions, so say why.
      AccessibilityInfo.announceForAccessibility(message);
    } finally {
      setIsSaving(false);
      setPending(null);
    }
  };

  return (
    <View>
      <ToggleRow
        label="Push notifications"
        detail={detail}
        isOn={pending ?? push.isEnabled}
        onChange={(isOn) => void toggle(isOn)}
        isDisabled={!push.isReady || isSaving}
        accessibilityHint={push.isBlocked && !push.isEnabled ? 'Opens Settings' : undefined}
      />
      {error ? (
        <Text style={[textStyles.caption, { color: colors.danger }]} accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

/** At the bottom of the page when there is room, as drawn. */
function Legal() {
  return (
    <View style={styles.legal}>
      <SectionTitle title="Legal" variant="group" detail={IN_BROWSER} />
      <View style={styles.rows}>
        <LegalRows />
      </View>
    </View>
  );
}

function LegalRows() {
  return LEGAL_PAGES.map((each) => <Row key={each.path} label={each.label} onPress={() => openSitePage(each.path)} />);
}

const styles = StyleSheet.create({
  page: { flexGrow: 1, paddingTop: 32, paddingHorizontal: pageEdge },
  // It brings its own side margins.
  unchecked: { marginHorizontal: -pageEdge },
  contact: { marginTop: 4, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 16 },
  phone: { flexShrink: 1 },
  activity: { marginTop: 28 },
  section: { marginTop: 44 },
  rows: { marginTop: 8 },
  remove: { marginTop: 8, alignItems: 'center' },
  legal: { marginTop: 'auto', paddingTop: 44 },
});
