import { useCallback, useState, type ReactNode } from 'react';
import { router, useFocusEffect, useSegments, type Href } from 'expo-router';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
  type KeyboardTypeOptions,
} from 'react-native';
import { useSafeAreaFrame } from 'react-native-safe-area-context';
import type { UserProfile } from '@buybuild/contracts/types';
import { DeleteAccountSheet } from '@/features/account/DeleteAccountSheet';
import { usePremiumAccess } from '@/features/premium/useMembership';
import { LEGAL_PAGES, OPENS_IN_BROWSER, openSitePage } from '@/features/account/legalLinks';
import { draftFrom, profilePatch, validateProfile, type ProfileDraft } from '@/features/account/profileForm';
import { useProfile, useUpdateProfile } from '@/features/account/useProfile';
import { formatPhone } from '@/features/reveals/contactState';
import { useContactReveals } from '@/features/reveals/useReveals';
import { Button } from '@/features/ui/Button';
import { Icon } from '@/features/ui/Icon';
import { LoadingSkeleton } from '@/features/ui/LoadingSkeleton';
import { MATERIALS_ORDERING } from '@/features/marketplace/materialsOrdering';
import { accountPath, isTabShown } from '@/features/navigation/sections';
import { usePush } from '@/features/notifications/PushProvider';
import { isPushAvailable } from '@/features/notifications/pushDevice';
import { useUnreadCount } from '@/features/notifications/useNotifications';
import { ScreenState } from '@/features/ui/ScreenState';
import { SessionUnchecked } from '@/features/session/SessionUnchecked';
import { isOffline } from '@/lib/network';
import { useSession } from '@/lib/sessionContext';
import { BlockedPeople } from '@/features/reveals/BlockedPeople';
import { useKeyboardInset } from '@/lib/useKeyboardInset';
import { colors, fonts, minTouch, radius, textStyles } from '@/lib/theme';

/**
 * Account (screen 13), the same screen in every section's Account tab.
 *
 * Signed out it stays a tab: a Sign in button and the legal links, never a
 * redirect, so Close on sign-in has somewhere to come back to and the privacy
 * policy is one tap away for anyone (App Review 5.1.1(i) and (v)).
 *
 * Signed in: who you are (from `/v1/auth/me`), then rows to the screens that
 * hold your things — they already exist, so Account links rather than repeats
 * them — your reveals, blocked people, settings, legal, Sign out, and Delete
 * account last.
 *
 * No WhatsApp toggle, on purpose: nothing sends WhatsApp yet, so the app does
 * not repeat a promise the product does not keep.
 */
export default function Account() {
  const { user, isRestoring, uncheckedReason, signOut } = useSession();
  // How far above the bottom of the window this page ends: the tab bar's height.
  const [below, setBelow] = useState(0);
  const keyboard = useKeyboardInset(below);
  const { height: windowHeight } = useSafeAreaFrame();
  const segments = useSegments();
  // Said until the person leaves this tab, so a later sign-out does not say it again.
  const [isDeleted, setIsDeleted] = useState(false);
  useFocusEffect(useCallback(() => () => setIsDeleted(false), []));

  if (isRestoring) {
    return (
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.page}>
        <LoadingSkeleton label="Loading your account" variant="row" count={2} />
      </ScrollView>
    );
  }

  if (uncheckedReason !== null) {
    return (
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.page}>
        <SessionUnchecked />
        <Legal />
      </ScrollView>
    );
  }

  if (!user) {
    return (
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.page}>
        <ScreenState
          kind="empty"
          title={isDeleted ? 'Your account has been deleted' : 'Sign in to your account'}
          message={
            isDeleted
              ? 'You are signed out. You can still browse homes, materials and services.'
              : 'Browse homes, materials and services without one. Sign in to contact owners, save homes or post a property.'
          }
          action={{
            label: 'Sign in',
            onPress: () => router.push(`/auth?next=${encodeURIComponent(accountPath(segments))}`),
          }}
        />
        <Legal />
      </ScrollView>
    );
  }

  // Sign out leaves the person on this tab, now signed out: browsing goes on.
  const leave = () => void signOut();

  return (
    <ScrollView
      style={{ marginBottom: keyboard }}
      onLayout={(event) => {
        // The height comes from the event: the measured one can be a layout behind.
        const end = event.nativeEvent.layout.height + keyboard;
        event.currentTarget.measureInWindow((_x, y) => setBelow(Math.max(0, windowHeight - y - end)));
      }}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={styles.page}
      keyboardShouldPersistTaps="handled"
    >
      <Profile userId={user.id} />

      <Group title="Your activity">
        <InboxRow userId={user.id} />
        <Row label="My listings" href="/sell/listings" />
        <Row label="Leads" detail="People who asked for your number" href="/sell/leads" />
        <Row label="Saved" detail="Homes and searches" href="/saved" />
        <Row label="My requirements" detail="What you are looking for" href="/requirements" />
        {isTabShown('(orders)', { isOrdering: MATERIALS_ORDERING }) ? (
          <Row label="Orders" detail="Building materials" href="/orders" />
        ) : null}
        {isTabShown('(interests)', { isOrdering: MATERIALS_ORDERING }) ? (
          <Row label="Service interests" href="/interests" />
        ) : null}
        <Row label="Sell materials" detail={OPENS_IN_BROWSER} onPress={() => openSitePage('/seller')} />
      </Group>

      <RevealedNumbers />
      <PremiumRow userId={user.id} />
      <BlockedPeople />

      <Group title="Settings">
        {isPushAvailable ? (
          <>
            <PushSwitch />
            {/* No in-app preferences API: the phone's own settings hold them. */}
            <Row label="Notification settings" detail="Opens Settings" onPress={() => void Linking.openSettings()} />
          </>
        ) : null}
        <Row label="Help and support" detail={OPENS_IN_BROWSER} onPress={() => openSitePage('/support')} />
      </Group>

      <Legal />

      <Button label="Sign out" variant="secondary" onPress={leave} />

      {/* Last and red: permanent, and it asks first (DESIGN.md, screen 13). */}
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
    </ScrollView>
  );
}

/** Its own component so that signing out, however it happens, closes the sheet for good. */
function DeleteAccount({ phone, onDeleted }: { phone: string; onDeleted: () => void }) {
  const [isOpen, setIsOpen] = useState(false);
  const close = () => setIsOpen(false);

  return (
    <>
      <Button label="Delete account" variant="destructive" onPress={() => setIsOpen(true)} />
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
    </>
  );
}

/** Name and number from `/v1/auth/me`, with its loading, offline and error states; Edit opens the form. */
function Profile({ userId }: { userId: string }) {
  const profile = useProfile(userId);
  const [isEditing, setIsEditing] = useState(false);

  if (profile.isPending) return <LoadingSkeleton label="Loading your profile" variant="row" count={1} />;

  if (profile.error) {
    const isUnsent = isOffline(profile.error);
    return (
      <ScreenState
        kind={isUnsent ? 'offline' : 'error'}
        title={isUnsent ? 'You’re offline' : 'Couldn’t load your profile'}
        message={
          isUnsent
            ? 'Your details need a connection. The rows below still open what this phone has already loaded.'
            : profile.error.message
        }
        action={{ label: 'Try again', onPress: () => void profile.refetch() }}
      />
    );
  }

  const { data } = profile;
  return (
    <>
      <View style={styles.card}>
        <View style={styles.headerRow}>
          <View style={styles.avatar}>
            <Icon name="user" size={24} color={colors.muted} />
          </View>
          <View style={styles.headerText}>
            <Text style={[textStyles.title, { color: colors.ink }]} accessibilityRole="header">
              {data.fullName || 'Add your name'}
            </Text>
            <Text style={[textStyles.subheadline, { color: colors.muted }]}>{formatPhone(data.phone)}</Text>
          </View>
        </View>
        <Button
          label={isEditing ? 'Done' : 'Edit profile'}
          variant="secondary"
          onPress={() => setIsEditing((current) => !current)}
        />
      </View>
      {/* Keyed by account, so the form starts from the saved values once and
          is never overwritten mid-typing by a background refetch. */}
      {isEditing ? <ProfileForm key={data.id} profile={data} /> : null}
    </>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle} accessibilityRole="header">
        {title}
      </Text>
      {children}
    </View>
  );
}

/** Premium, only while something is on sale or the account already pays (see showsPremium). */
function PremiumRow({ userId }: { userId: string }) {
  const { isVisible } = usePremiumAccess(userId);
  if (!isVisible) return null;
  return (
    <Group title="Premium">
      <Row label="Premium" detail="Owner numbers, subscription" href="/premium" />
    </Group>
  );
}

/** The inbox and how much of it is new: the only way there from Materials and Services, which have no bell. */
function InboxRow({ userId }: { userId: string }) {
  const unreadCount = useUnreadCount(userId);
  return <Row label="Notifications" detail={unreadCount > 0 ? `${unreadCount} unread` : undefined} href="/inbox" />;
}

/** One tappable row: a screen in the app (`href`) or something outside it (`onPress`). */
function Row({ label, detail, href, onPress }: { label: string; detail?: string; href?: Href; onPress?: () => void }) {
  const open = () => (href ? router.push(href) : onPress?.());
  return (
    <Pressable
      onPress={open}
      accessibilityRole={href ? 'button' : 'link'}
      accessibilityLabel={detail ? `${label}, ${detail}` : label}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.raised }]}
    >
      <View style={styles.headerText}>
        <Text style={[textStyles.body, { color: colors.ink }]}>{label}</Text>
        {detail ? <Text style={[textStyles.footnote, { color: colors.muted }]}>{detail}</Text> : null}
      </View>
      <Icon name="chevronRight" size={18} color={colors.muted} />
    </Pressable>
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
  const detail = push.isEnabled
    ? 'On for this phone'
    : push.isBlocked
      ? 'Off in your phone’s Settings'
      : 'Off';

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
      <View style={styles.row}>
        <View style={styles.headerText}>
          <Text style={[textStyles.body, { color: colors.ink }]}>Push notifications</Text>
          <Text style={[textStyles.footnote, { color: colors.muted }]}>{detail}</Text>
        </View>
        {isSaving ? <ActivityIndicator color={colors.muted} /> : null}
        <Switch
          value={pending ?? push.isEnabled}
          onValueChange={(isOn) => void toggle(isOn)}
          disabled={!push.isReady || isSaving}
          accessibilityLabel="Push notifications"
          trackColor={{ true: colors.ink, false: colors.raised }}
          thumbColor={(pending ?? push.isEnabled) ? colors.page : colors.muted}
          ios_backgroundColor={colors.raised}
          accessibilityHint={push.isBlocked && !push.isEnabled ? 'Opens Settings' : undefined}
        />
      </View>
      {error ? (
        <Text style={[textStyles.footnote, { color: colors.error }]} accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

function Legal() {
  return (
    <Group title="Legal">
      {LEGAL_PAGES.map((page) => (
        <Row key={page.path} label={page.label} detail={OPENS_IN_BROWSER} onPress={() => openSitePage(page.path)} />
      ))}
    </Group>
  );
}

function ProfileForm({ profile }: { profile: UserProfile }) {
  const original = draftFrom(profile);
  const [draft, setDraft] = useState<ProfileDraft>(original);
  const [showErrors, setShowErrors] = useState(false);
  const save = useUpdateProfile();

  const errors = validateProfile(draft, original);
  const patch = profilePatch(draft, original);
  const hasChanges = Object.keys(patch).length > 0 || Object.keys(errors).length > 0;
  const set = (field: keyof ProfileDraft) => (text: string) => {
    save.reset();
    setDraft((current) => ({ ...current, [field]: text }));
  };

  const submit = () => {
    setShowErrors(true);
    if (Object.keys(errors).length > 0 || Object.keys(patch).length === 0) return;
    save.mutate(patch);
  };

  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>Your details</Text>

      <View style={styles.field}>
        <Text style={styles.label}>Phone</Text>
        {/* The account is the phone number — changing it is a new sign-in,
            not a text field. */}
        <Text style={styles.readOnly}>{formatPhone(profile.phone)}</Text>
      </View>

      <Field label="Name" value={draft.fullName} onChange={set('fullName')} error={showErrors ? errors.fullName : undefined} autoComplete="name" />
      <Field
        label="Email"
        value={draft.email}
        onChange={set('email')}
        error={showErrors ? errors.email : undefined}
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        optional
      />
      <Field label="City" value={draft.city} onChange={set('city')} error={showErrors ? errors.city : undefined} optional />
      <Field
        label="Pincode"
        hint="Which sellers serve you depends on this."
        value={draft.pincode}
        onChange={(text) => set('pincode')(text.replace(/\D/g, '').slice(0, 6))}
        error={showErrors ? errors.pincode : undefined}
        keyboardType="number-pad"
        optional
      />
      <Field
        label="GSTIN"
        hint="For GST invoices on business purchases."
        value={draft.gstin}
        onChange={(text) => set('gstin')(text.toUpperCase().slice(0, 15))}
        error={showErrors ? errors.gstin : undefined}
        autoCapitalize="characters"
        optional
      />

      <Pressable
        style={[styles.button, (!hasChanges || save.isPending) && styles.buttonDisabled]}
        disabled={!hasChanges || save.isPending}
        onPress={submit}
        accessibilityRole="button"
        accessibilityState={{ disabled: !hasChanges || save.isPending }}
      >
        <Text style={[styles.buttonText, (!hasChanges || save.isPending) && styles.buttonTextDisabled]}>{save.isPending ? 'Saving…' : 'Save changes'}</Text>
      </Pressable>

      {save.isSuccess ? (
        <Text style={styles.saved} accessibilityLiveRegion="polite">
          Saved.
        </Text>
      ) : null}
      {save.error ? (
        <Text style={styles.errorText} accessibilityLiveRegion="polite">
          {save.error.message}
        </Text>
      ) : null}
    </View>
  );
}

function Field({
  label,
  hint,
  value,
  onChange,
  error,
  optional = false,
  keyboardType,
  autoCapitalize,
  autoComplete,
}: {
  label: string;
  hint?: string;
  value: string;
  onChange: (text: string) => void;
  error: string | undefined;
  optional?: boolean;
  keyboardType?: KeyboardTypeOptions;
  autoCapitalize?: 'none' | 'characters' | 'words' | 'sentences';
  autoComplete?: 'name' | 'email';
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>
        {label}
        {optional ? <Text style={styles.optional}> · optional</Text> : null}
      </Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        style={[styles.input, error !== undefined && styles.inputError]}
        accessibilityLabel={label}
        accessibilityHint={hint}
        keyboardType={keyboardType}
        autoCapitalize={autoCapitalize}
        autoComplete={autoComplete}
        autoCorrect={false}
      />
      {hint && error === undefined ? <Text style={styles.hint}>{hint}</Text> : null}
      {error !== undefined ? <Text style={styles.fieldError}>{error}</Text> : null}
    </View>
  );
}

/**
 * The numbers this account has been given, and how many are left.
 *
 * These are the person's own reveals — numbers they already asked for and
 * were given — so showing them again here is not a disclosure, and calling one
 * costs nothing.
 */
function RevealedNumbers() {
  const { user } = useSession();
  const reveals = useContactReveals(user?.id ?? null);

  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>Numbers you have revealed</Text>

      {reveals.isPending ? <ActivityIndicator color={colors.muted} /> : null}
      {reveals.error ? <Text style={styles.errorText}>Could not load your reveals.</Text> : null}

      {reveals.data ? (
        <>
          <Text style={styles.muted}>
            {reveals.data.revealsRemaining} of {reveals.data.monthlyQuota} free reveals left this month.
          </Text>
          {reveals.data.items.length === 0 ? (
            <Text style={styles.body}>
              None yet. Open a property or a business to see its owner&apos;s number.
            </Text>
          ) : (
            reveals.data.items.map((item) => (
              <View key={item.id} style={styles.revealRow}>
                <View style={styles.revealText}>
                  <Text style={styles.revealName}>{item.subjectName}</Text>
                  <Text style={styles.revealPhone} selectable>
                    {formatPhone(item.phone)}
                  </Text>
                  <Text style={styles.hint}>{item.subjectType === 'listing' ? 'Property' : 'Business'}</Text>
                </View>
                <Pressable
                  style={styles.callButton}
                  onPress={() => void Linking.openURL(`tel:${item.phone}`)}
                  accessibilityRole="button"
                  accessibilityLabel={`Call ${item.subjectName}`}
                >
                  <Text style={styles.callText}>Call</Text>
                </Pressable>
              </View>
            ))
          )}
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, paddingBottom: 40, gap: 14, backgroundColor: colors.page },
  state: { alignItems: 'center', gap: 10, paddingVertical: 32 },
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.card,
    padding: 14,
    gap: 12,
  },
  cardTitle: { fontSize: 11, fontFamily: fonts.bold, color: colors.muted, textTransform: 'uppercase' },
  field: { gap: 4 },
  label: { fontSize: 13, fontFamily: fonts.bold, color: colors.ink },
  optional: { fontFamily: fonts.regular, color: colors.muted },
  readOnly: { fontSize: 15, fontFamily: fonts.regular, color: colors.body },
  input: {
    borderColor: colors.control,
    borderWidth: 1,
    borderRadius: radius.control,
    paddingHorizontal: 12,
    minHeight: 44,
    fontSize: 15, fontFamily: fonts.regular,
    color: colors.ink,
    backgroundColor: colors.surface,
  },
  inputError: { borderColor: colors.error },
  hint: { fontSize: 12, fontFamily: fonts.regular, color: colors.muted },
  fieldError: { fontSize: 12, fontFamily: fonts.bold, color: colors.error },
  body: { fontSize: 13, fontFamily: fonts.regular, color: colors.body, lineHeight: 19 },
  muted: { fontSize: 12, fontFamily: fonts.regular, color: colors.muted },
  saved: { fontSize: 13, fontFamily: fonts.bold, color: colors.success },
  errorText: { color: colors.error, fontFamily: fonts.bold, fontSize: 13 },
  button: {
    backgroundColor: colors.action,
    borderRadius: radius.control,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonDisabled: { backgroundColor: colors.raised },
  buttonTextDisabled: { color: colors.muted },
  buttonText: { color: colors.onAction, fontFamily: fonts.bold, fontSize: 14 },
  buttonQuiet: {
    borderColor: colors.control,
    borderWidth: 1,
    borderRadius: radius.control,
    minHeight: 44,
    paddingHorizontal: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonQuietText: { color: colors.ink, fontFamily: fonts.bold, fontSize: 13 },
  revealRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    borderTopColor: colors.surfaceDim,
    borderTopWidth: 1,
    paddingTop: 10,
  },
  revealText: { flexShrink: 1, gap: 2 },
  revealName: { fontSize: 14, fontFamily: fonts.bold, color: colors.ink },
  revealPhone: { fontSize: 15, fontFamily: fonts.regular, color: colors.ink },
  callButton: {
    minHeight: 44,
    minWidth: 64,
    paddingHorizontal: 14,
    borderRadius: radius.control,
    backgroundColor: colors.raised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  callText: { color: colors.ink, fontFamily: fonts.bold, fontSize: 13 },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  headerText: { flexShrink: 1, flexGrow: 1, gap: 2 },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.raised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: {
    minHeight: minTouch,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 6,
    borderTopColor: colors.surfaceDim,
    borderTopWidth: 1,
  },
});
