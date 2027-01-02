import { useCallback, useState } from 'react';
import { router, useFocusEffect, useSegments, type Href } from 'expo-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AccessibilityInfo, ScrollView, StyleSheet, Text, View } from 'react-native';
import { logoutOtherSessions } from '@/features/account/account.client';
import { AccountGuest, CityRow } from '@/features/account/AccountGuest';
import { AccountHeader } from '@/features/account/AccountHeader';
import { ActivityGrid } from '@/features/account/ActivityGrid';
import { AppearanceRow } from '@/features/account/AppearanceRow';
import { BlockedNotice } from '@/features/account/BlockedNotice';
import { BlockedRow } from '@/features/account/BlockedRow';
import { DeleteAccountSheet } from '@/features/account/DeleteAccountSheet';
import { IconRow } from '@/features/account/IconRow';
import { OPENS_IN_BROWSER, openSitePage } from '@/features/account/legalLinks';
import { MyListingsCard } from '@/features/account/MyListingsCard';
import { PremiumStrip } from '@/features/account/PremiumStrip';
import { RowCard } from '@/features/account/RowCard';
import { useAccountBlock } from '@/features/account/useAccountBlock';
import { MATERIALS_ORDERING } from '@/features/marketplace/materialsOrdering';
import { accountPath, isTabShown, ownListPath } from '@/features/navigation/sections';
import { PAGE_END, useTabBarSpace } from '@/features/navigation/tabBarSpace';
import { isPushAvailable } from '@/features/notifications/pushDevice';
import { usePush } from '@/features/notifications/PushProvider';
import { useUnreadCount } from '@/features/notifications/useNotifications';
import { useCanApply } from '@/features/professional/useCanApply';
import { useHasShop } from '@/features/seller/useSeller';
import { SessionUnchecked } from '@/features/session/SessionUnchecked';
import { formatPhoneUnbroken } from '@/features/reveals/contactState';
import { Button } from '@/features/ui/Button';
import { useMaterialList } from '@/features/marketplace/useMaterialList';
import { ConfirmSheet } from '@/features/ui/ConfirmSheet';
import type { IconName } from '@/features/ui/Icon';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { StatusBarCover, useScrolled } from '@/features/ui/StatusBarCover';
import { TextLink } from '@/features/ui/TextLink';
import { LogoLoader } from '@/features/welcome/LogoLoader';
import { useSession } from '@/lib/sessionContext';
import { pageEdge, textStyles } from '@/lib/theme';
import { useAnnounce } from '@/lib/useAnnounce';
import { useColors } from '@/lib/useColors';

/**
 * Account, the same screen in every section's Account tab.
 *
 * Signed out it stays a tab: a Sign in button and the rows open to everyone,
 * never a redirect, so Close on sign-in has somewhere to come back to and the
 * privacy policy stays in reach of anyone (App Review 5.1.1(i) and (v)).
 *
 * Signed in: the header with the name, My listings, the activity tiles, then
 * the rows and settings. Edit profile, revealed numbers, blocked people and
 * notification settings are pages of their own; the policies are on About.
 *
 * No WhatsApp toggle, on purpose: nothing sends WhatsApp yet, so the app does
 * not repeat a promise the product does not keep.
 */
export default function Account() {
  const c = useColors();
  const tabSpace = useTabBarSpace();
  const { user, isRestoring, uncheckedReason, signOut } = useSession();
  const segments = useSegments();
  const block = useAccountBlock();
  // Said until the person leaves this tab, so a later sign-out does not say it again.
  const [isDeleted, setIsDeleted] = useState(false);
  useFocusEffect(useCallback(() => () => setIsDeleted(false), []));
  // A number change whose answer was lost: this page is still mounted under that one, so it has to ask again.
  const queryClient = useQueryClient();
  useFocusEffect(
    useCallback(() => void queryClient.refetchQueries({ queryKey: ['profile'], stale: true }), [queryClient]),
  );

  // Signed in and signed out are two pages: each opens at its top.
  const page = user ? 'account' : 'guest';
  const { isScrolled, scrolling } = useScrolled(page);
  if (isRestoring) return <LogoLoader label="Loading your account" />;

  const isUnchecked = uncheckedReason !== null;
  // Sign out leaves the person on this tab, now signed out: browsing goes on.
  const leave = () => void signOut();

  return (
    <View style={[styles.fill, { backgroundColor: c.surface }]}>
      <ScrollView
        key={page}
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[styles.page, { paddingBottom: PAGE_END + tabSpace }]}
        {...scrolling}
      >
        {isUnchecked ? (
          <>
            <ScreenHeader title="You" />
            <SessionUnchecked />
            <Open title="Still open to you" canPickCity={false} />
          </>
        ) : !user ? (
          <>
            <AccountGuest
              title={isDeleted ? 'Your account is deleted' : 'Hello'}
              message={
                isDeleted
                  ? 'You are signed out, and your listings are off the app. Thank you for being with us.'
                  : 'Look around as long as you like. Sign in when you find something.'
              }
              isDeleted={isDeleted}
              onSignIn={() => router.push(`/auth?next=${encodeURIComponent(accountPath(segments))}`)}
            />
            {isDeleted ? null : <Open title="Open to everyone" canPickCity />}
          </>
        ) : (
          <>
            <AccountHeader user={user} />
            <View style={styles.sides}>
              {block ? (
                <OverlapCard padding={16}>
                  <BlockedNotice block={block} />
                </OverlapCard>
              ) : null}
              <View style={styles.cards}>
                <MyListingsCard title="My listings" userId={user.id} />
                <ActivityGrid userId={user.id} />
              </View>

              <Orders userId={user.id} />
              <PremiumStrip userId={user.id} />
              <Settings userId={user.id} />
              <Offers userId={user.id} />

              <SignOut phone={user.phone} onSignOut={leave} />
              <SignOutOthers />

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
            </View>
          </>
        )}
      </ScrollView>
      {/* Keyed, so after a sign out it sets the clock last, over the guest page's orange top. */}
      <StatusBarCover key={`${page}-clock`} isShown={isScrolled} />
    </View>
  );
}

/** Asks first: coming back takes a new code. */
function SignOut({ phone, onSignOut }: { phone: string; onSignOut: () => void }) {
  const [isAsking, setAsking] = useState(false);
  const hasList = useMaterialList().list.items.length > 0;
  return (
    <View style={styles.signOut}>
      <Button label="Sign out" variant="secondary" onPress={() => setAsking(true)} />
      {isAsking ? (
        <ConfirmSheet
          isVisible
          title="Sign out of this phone?"
          message={`Your saved homes and listings stay in your account.${hasList ? ' Your materials list on this phone is cleared.' : ''} To come back, sign in with ${formatPhoneUnbroken(phone)}.`}
          confirmLabel="Sign out"
          cancelLabel="Stay signed in"
          onConfirm={onSignOut}
          onClose={() => setAsking(false)}
        />
      ) : null}
    </View>
  );
}

const OTHERS_SIGNED_OUT = 'Signed out of your other devices.';

/** For a lost phone or a shared computer. This phone stays signed in. */
function SignOutOthers() {
  const c = useColors();
  const { registerAgain } = usePush();
  const [isAsking, setAsking] = useState(false);
  const others = useMutation({
    mutationFn: logoutOtherSessions,
    onSuccess: () => setAsking(false),
    // The server forgets this phone's alerts too. Also after a lost answer, when it may have done so.
    onSettled: () => void registerAgain(),
  });
  useAnnounce(others.isSuccess ? OTHERS_SIGNED_OUT : '');

  return (
    <View style={styles.remove}>
      <TextLink
        label="Sign out of other devices"
        onPress={() => {
          others.reset();
          setAsking(true);
        }}
      />
      {others.isSuccess ? (
        <Text accessibilityLiveRegion="polite" style={[textStyles.note, { color: c.muted }]}>
          {OTHERS_SIGNED_OUT}
        </Text>
      ) : null}
      {isAsking ? (
        <ConfirmSheet
          isVisible
          title="Sign out of other devices?"
          message="Use this if you lost a phone or signed in on a shared computer. You stay signed in on this phone."
          confirmLabel="Sign out other devices"
          onConfirm={() => others.mutate()}
          onClose={() => setAsking(false)}
          isLoading={others.isPending}
          error={others.error?.message}
        />
      ) : null}
    </View>
  );
}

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

/** What this account asked for, bought or was told. */
function Orders({ userId }: { userId: string }) {
  const segments = useSegments();
  const shown = { isOrdering: MATERIALS_ORDERING };
  return (
    <View style={styles.section}>
      <SectionTitle title={MATERIALS_ORDERING ? 'Orders and work' : 'Enquiries and work'} />
      <RowCard>
        {isTabShown('(orders)', shown) ? (
          <Row icon="receipt" label="My orders" detail="Building materials" href="/orders" />
        ) : null}
        <Row icon="shop" label="My enquiries" detail="Shops you asked about materials" href="/my-material-enquiries" />
        <ShopEnquiriesRow userId={userId} />
        {isTabShown('(interests)', shown) ? (
          <Row icon="message" label="Service interests" detail="Workers you liked" href={ownListPath(segments, '/interests')} />
        ) : null}
        <InboxRow userId={userId} />
        <Row icon="clock" label="Recently viewed" href="/recently-viewed" />
      </RowCard>
    </View>
  );
}

function Settings({ userId }: { userId: string }) {
  const segments = useSegments();
  return (
    <View style={styles.section}>
      <SectionTitle title="Settings" />
      <RowCard>
        <AppearanceRow />
        {isPushAvailable ? <PushRow /> : null}
        <BlockedRow userId={userId} />
        <Row icon="help" label="Help" detail="Ask us anything" href={ownListPath(segments, '/support')} />
        <Row icon="document" label="About and policies" href="/about" />
      </RowCard>
    </View>
  );
}

function PushRow() {
  const { isEnabled } = usePush();
  return (
    <Row icon="bell" label="Notification settings" detail={isEnabled ? 'On for this phone' : 'Off for this phone'} href="/notification-settings" />
  );
}

/** What else an account can become. */
function Offers({ userId }: { userId: string }) {
  const canApply = useCanApply();
  // The answer "Enquiries to your shop" above already asks for, so no request of its own.
  const hasShop = useHasShop(userId);
  return (
    <View style={styles.offers}>
      <RowCard>
        <Row icon="shop" label={hasShop ? 'Manage your shop' : 'Sell materials'} detail={OPENS_IN_BROWSER} onPress={() => openSitePage('/seller')} />
        <Row icon="wrench" label="List your service" detail="For masons, plumbers and more" href="/sell/service" />
        {canApply ? <Row icon="idCard" label="Become an agent or builder" href="/become-pro" /> : null}
      </RowCard>
    </View>
  );
}

/** Buyers' enquiries to this account's shop, only when it has one. */
function ShopEnquiriesRow({ userId }: { userId: string }) {
  const segments = useSegments();
  return useHasShop(userId) ? <Row icon="people" label="Enquiries to your shop" href={ownListPath(segments, '/sell/enquiries')} /> : null;
}

/** The inbox and how much of it is new, inside this section's Account so Back returns here. */
function InboxRow({ userId }: { userId: string }) {
  const unreadCount = useUnreadCount(userId);
  const isNew = unreadCount > 0;
  return (
    <Row
      icon="bell"
      label="Notifications"
      detail={isNew ? `${unreadCount} unread` : undefined}
      isMarked={isNew}
      href="/inbox"
    />
  );
}

/** One row: a screen in the app (`href`) or something outside it (`onPress`). */
function Row({
  icon,
  label,
  detail,
  isMarked = false,
  href,
  onPress,
}: {
  icon: IconName;
  label: string;
  detail?: string;
  /** Something new behind it: its icon stands on the section's tint. */
  isMarked?: boolean;
  href?: Href;
  onPress?: () => void;
}) {
  return (
    <IconRow
      icon={icon}
      title={label}
      detail={detail}
      look={isMarked ? 'tint' : 'plain'}
      role={href ? 'button' : 'link'}
      accessibilityHint={href || detail ? undefined : OPENS_IN_BROWSER}
      onPress={() => (href ? router.push(href) : onPress?.())}
    />
  );
}

/** Signed out, or unchecked: what needs no account, with help for a code that never arrives and the policies anyone may read. */
function Open({ title, canPickCity }: { title: string; canPickCity: boolean }) {
  return (
    <View style={[styles.section, styles.sides]}>
      <SectionTitle title={title} />
      <RowCard>
        {canPickCity ? <CityRow /> : <Row icon="home" label="Browse homes" href="/" />}
        <Row icon="clock" label="Recently viewed" href="/recently-viewed" />
        <AppearanceRow />
        <Row icon="help" label="Help" detail={OPENS_IN_BROWSER} onPress={() => openSitePage('/support')} />
        <Row icon="document" label="About and policies" href="/about" />
      </RowCard>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  page: { flexGrow: 1 },
  sides: { paddingHorizontal: pageEdge },
  cards: { marginTop: 12, gap: 12 },
  section: { marginTop: 20, gap: 10 },
  offers: { marginTop: 12 },
  signOut: { marginTop: 16 },
  remove: { marginTop: 8, alignItems: 'center' },
});
