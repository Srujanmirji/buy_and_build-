import { useCallback, useState } from 'react';
import { router, useFocusEffect, useSegments, type Href } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { AccessibilityInfo, Linking, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AccountGuest } from '@/features/account/AccountGuest';
import { AccountHeader, CARD_LIFT } from '@/features/account/AccountHeader';
import { ActivityGrid } from '@/features/account/ActivityGrid';
import { BlockedNotice } from '@/features/account/BlockedNotice';
import { BlockedRow } from '@/features/account/BlockedRow';
import { DeleteAccountSheet } from '@/features/account/DeleteAccountSheet';
import { LEGAL_PAGES, OPENS_IN_BROWSER, openSitePage } from '@/features/account/legalLinks';
import { MyListingsCard } from '@/features/account/MyListingsCard';
import { PushSwitch } from '@/features/account/PushSwitch';
import { CardLine, RowCard } from '@/features/account/RowCard';
import { useAccountBlock } from '@/features/account/useAccountBlock';
import { MATERIALS_ORDERING } from '@/features/marketplace/materialsOrdering';
import { accountPath, isTabShown, ownListPath } from '@/features/navigation/sections';
import { PAGE_END, useTabBarSpace } from '@/features/navigation/tabBarSpace';
import { isPushAvailable } from '@/features/notifications/pushDevice';
import { useUnreadCount } from '@/features/notifications/useNotifications';
import { usePremiumAccess } from '@/features/premium/useMembership';
import { useCanApply } from '@/features/professional/useCanApply';
import { useHasShop } from '@/features/seller/useSeller';
import { SessionUnchecked } from '@/features/session/SessionUnchecked';
import { Button } from '@/features/ui/Button';
import { DisclosureRow } from '@/features/ui/DisclosureRow';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { StatusBarCover, useScrolled } from '@/features/ui/StatusBarCover';
import { TextLink } from '@/features/ui/TextLink';
import { useSession } from '@/lib/sessionContext';
import { colors, pageEdge } from '@/lib/theme';

/**
 * Account, the same screen in every section's Account tab.
 *
 * Signed out it stays a tab: a Sign in button and the legal links, never a
 * redirect, so Close on sign-in has somewhere to come back to and the privacy
 * policy is one tap away for anyone (App Review 5.1.1(i) and (v)).
 *
 * Signed in: the header with the name, My listings, the activity tiles, then
 * the rows and settings. Edit profile, revealed numbers and blocked people are
 * pages of their own.
 *
 * No WhatsApp toggle, on purpose: nothing sends WhatsApp yet, so the app does
 * not repeat a promise the product does not keep.
 */
export default function Account() {
  const tabSpace = useTabBarSpace();
  const { user, isRestoring, uncheckedReason, signOut } = useSession();
  const { top } = useSafeAreaInsets();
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

  const { isScrolled, scrolling } = useScrolled();
  const page = {
    contentInsetAdjustmentBehavior: 'automatic' as const,
    contentContainerStyle: [styles.page, { paddingBottom: PAGE_END + tabSpace }],
  };
  // Without a tinted header nothing else keeps the page clear of the clock.
  const underClock = { marginTop: top };

  if (isRestoring) {
    return (
      <ScrollView keyboardShouldPersistTaps="handled" style={underClock} {...page}>
        <View style={styles.sides}>
          <LoadingSkeleton label="Loading your account" variant="row" count={2} />
        </View>
      </ScrollView>
    );
  }

  if (uncheckedReason !== null) {
    return (
      <ScrollView keyboardShouldPersistTaps="handled" style={underClock} {...page}>
        <SessionUnchecked />
        <Legal />
      </ScrollView>
    );
  }

  // Sign out leaves the person on this tab, now signed out: browsing goes on.
  const leave = () => void signOut();

  return (
    <View style={[styles.fill, { backgroundColor: colors.page }]}>
      <ScrollView keyboardShouldPersistTaps="handled" {...page} {...scrolling}>
        {!user ? (
          <>
            <AccountGuest
              title={isDeleted ? 'Your account\nhas been deleted' : 'Sign in to your account'}
              message={
                isDeleted
                  ? 'You are signed out. You can still browse homes, materials and services.'
                  : 'Browse homes, materials and services without one. Sign in to contact owners, save homes or post a property.'
              }
              isDeleted={isDeleted}
              onSignIn={() => router.push(`/auth?next=${encodeURIComponent(accountPath(segments))}`)}
            />
            <Legal />
          </>
        ) : (
          <>
            <AccountHeader user={user} />
            <View style={styles.sides}>
              {block ? (
                <View style={styles.blocked}>
                  <OverlapCard lift={CARD_LIFT} padding={20}>
                    <BlockedNotice block={block} />
                  </OverlapCard>
                </View>
              ) : null}
              <MyListingsCard title="My listings" userId={user.id} lift={block ? 0 : CARD_LIFT} />
              <ActivityGrid userId={user.id} hasInterests={isTabShown('(interests)', { isOrdering: MATERIALS_ORDERING })} />

              {/* Not on the first drawing: the inbox and what else the app opens. */}
              <View style={styles.extras}>
                <RowCard>
                  <InboxRow userId={user.id} />
                  <Row label="Recently viewed" href="/recently-viewed" />
                  <PremiumRow userId={user.id} />
                  {isTabShown('(orders)', { isOrdering: MATERIALS_ORDERING }) ? (
                    <Row label="Orders" detail="Building materials" href="/orders" />
                  ) : null}
                  <Row label="My enquiries" detail="Shops you asked about materials" href="/my-material-enquiries" />
                  <ShopEnquiriesRow userId={user.id} />
                  <BecomeProRow />
                  <Row label="Sell materials" detail={OPENS_IN_BROWSER} onPress={() => openSitePage('/seller')} />
                </RowCard>
              </View>

              <Settings userId={user.id} />

              <View style={styles.signOut}>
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
            </View>
          </>
        )}
      </ScrollView>
      <StatusBarCover isShown={isScrolled} tone="properties" />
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

/** With push on, the switch leads and the legal pages get their own card; without it, one card. */
function Settings({ userId }: { userId: string }) {
  const segments = useSegments();
  const help = <Row label="Help and support" href={ownListPath(segments, '/support')} />;
  const legal = (
    <>
      <Row label="About us" href="/about" />
      <LegalRows />
      <Row label="What deleting your account does" detail={OPENS_IN_BROWSER} onPress={() => openSitePage('/delete-account')} />
    </>
  );

  return (
    <View style={styles.settings}>
      <View style={styles.title}>
        <SectionTitle title={isPushAvailable ? 'Settings' : 'Help and settings'} variant="heading" />
      </View>
      {isPushAvailable ? (
        <View style={styles.cards}>
          <PushSwitch />
          <RowCard>
            {/* No in-app preferences API: the phone's own settings hold them. */}
            <Row label="Notification settings" detail="Opens Settings" onPress={() => void Linking.openSettings()} />
            {help}
            <BlockedRow userId={userId} />
          </RowCard>
          <RowCard>{legal}</RowCard>
        </View>
      ) : (
        <RowCard>
          {help}
          <BlockedRow userId={userId} />
          {legal}
        </RowCard>
      )}
    </View>
  );
}

/** Premium, only while something is on sale or the account already pays (see showsPremium). */
function PremiumRow({ userId }: { userId: string }) {
  const { isVisible } = usePremiumAccess(userId);
  return isVisible ? <Row label="Premium" detail="More owner numbers each month" href="/premium" /> : null;
}

/** The way into an agent or builder application, for an account that never made one. */
function BecomeProRow() {
  return useCanApply() ? <Row label="Become an agent or builder" href="/become-pro" /> : null;
}

/** Buyers' enquiries to this account's shop, only when it has one. */
function ShopEnquiriesRow({ userId }: { userId: string }) {
  const segments = useSegments();
  return useHasShop(userId) ? <Row label="Enquiries to your shop" href={ownListPath(segments, '/sell/enquiries')} /> : null;
}

/** The inbox and how much of it is new, inside this section's Account so Back returns here. */
function InboxRow({ userId }: { userId: string }) {
  const unreadCount = useUnreadCount(userId);
  return <Row label="Notifications" detail={unreadCount > 0 ? `${unreadCount} unread` : undefined} href="/inbox" isDetailAtEnd />;
}

/** One row: a screen in the app (`href`) or something outside it (`onPress`). */
function Row({
  label,
  detail,
  isDetailAtEnd = false,
  href,
  onPress,
}: {
  label: string;
  detail?: string;
  /** A count beside the arrow in place of a line under the label. */
  isDetailAtEnd?: boolean;
  href?: Href;
  onPress?: () => void;
}) {
  return (
    <CardLine>
      <DisclosureRow
        title={label}
        subtitle={isDetailAtEnd ? undefined : detail}
        value={isDetailAtEnd ? detail : undefined}
        role={href ? 'button' : 'link'}
        accessibilityHint={href || detail ? undefined : OPENS_IN_BROWSER}
        onPress={() => (href ? router.push(href) : onPress?.())}
      />
    </CardLine>
  );
}

/** Signed out, or unchecked: help, for a code that never arrives or a complaint, and the two pages anyone may read. */
function Legal() {
  return (
    <View style={styles.legal}>
      <RowCard>
        <Row label="Recently viewed" href="/recently-viewed" />
        <Row label="Help and support" onPress={() => openSitePage('/support')} />
        <Row label="About us" href="/about" />
        <LegalRows />
      </RowCard>
    </View>
  );
}

function LegalRows() {
  return LEGAL_PAGES.map((each) => <Row key={each.path} label={each.label} onPress={() => openSitePage(each.path)} />);
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  page: { flexGrow: 1 },
  sides: { paddingHorizontal: pageEdge },
  extras: { marginTop: 12 },
  blocked: { marginBottom: 12 },
  settings: { marginTop: 32 },
  title: { marginBottom: 12 },
  cards: { gap: 10 },
  signOut: { marginTop: 24 },
  remove: { marginTop: 8, alignItems: 'center' },
  legal: { paddingTop: 16, paddingHorizontal: pageEdge },
});
