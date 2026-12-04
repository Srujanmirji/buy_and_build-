import { useState } from 'react';
import { Stack, router } from 'expo-router';
import {
  ActivityIndicator,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type KeyboardTypeOptions,
} from 'react-native';
import type { UserProfile } from '@buybuild/contracts/types';
import { DeleteAccountSheet } from '@/features/account/DeleteAccountSheet';
import { draftFrom, profilePatch, validateProfile, type ProfileDraft } from '@/features/account/profileForm';
import { useProfile, useUpdateProfile } from '@/features/account/useProfile';
import { formatPhone } from '@/features/reveals/contactState';
import { useContactReveals, useReceivedReveals } from '@/features/reveals/useReveals';
import { useSession } from '@/lib/sessionContext';
import { SavedSearchList } from '@/features/estate/SavedSearchList';
import { BlockedPeople } from '@/features/reveals/BlockedPeople';
import { colors, fonts, radius } from '@/lib/theme';

/**
 * The account: who you are, the numbers you have revealed, and signing out.
 *
 * No WhatsApp toggle, on purpose. The website offers "Send me order updates
 * on WhatsApp", ticked for everyone, and nothing sends WhatsApp — so the app
 * does not repeat a promise the product does not keep. It comes back when
 * WhatsApp updates are real.
 *
 * Signed out never reaches here; the route guard sends you to sign in.
 */
export default function Account() {
  const { user, signOut } = useSession();
  const profile = useProfile(user?.id ?? null);
  const [isDeleting, setIsDeleting] = useState(false);

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ headerShown: true, title: 'Account' }} />

      {profile.isPending ? <ActivityIndicator style={styles.state} /> : null}

      {profile.error ? (
        <View style={styles.state}>
          <Text style={styles.errorText}>{profile.error.message}</Text>
          <Pressable onPress={() => void profile.refetch()} style={styles.buttonQuiet} accessibilityRole="button">
            <Text style={styles.buttonQuietText}>Try again</Text>
          </Pressable>
        </View>
      ) : null}

      {/* Keyed by account, so the form starts from the saved values once and
          is never overwritten mid-typing by a background refetch. */}
      {profile.data ? <ProfileForm key={profile.data.id} profile={profile.data} /> : null}

      <WhoAsked />

      <RevealedNumbers />

      <SavedSearchList />
      <BlockedPeople />

      <Pressable
        style={styles.signOut}
        onPress={() => {
          void signOut();
          router.replace('/');
        }}
        accessibilityRole="button"
      >
        <Text style={styles.signOutText}>Sign out</Text>
      </Pressable>

      {/* Last and red: permanent, and it asks first (DESIGN.md, screen 13). */}
      <Pressable style={styles.signOut} onPress={() => setIsDeleting(true)} accessibilityRole="button">
        <Text style={styles.signOutText}>Delete account</Text>
      </Pressable>

      {user && isDeleting ? (
        <DeleteAccountSheet
          isVisible
          phone={user.phone}
          onClose={() => setIsDeleting(false)}
          onDeleted={() => {
            setIsDeleting(false);
            // Every session is already revoked on the server; this forgets the
            // token and everything cached on the phone.
            void signOut();
            router.replace('/');
          }}
        />
      ) : null}
    </ScrollView>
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
        hint="Which sellers deliver to you depends on this."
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
        <Text style={styles.buttonText}>{save.isPending ? 'Saving…' : 'Save changes'}</Text>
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
/**
 * Who asked for your number — where the "someone asked" notification lands.
 * Each of them agreed, before revealing, that you would see this.
 */
function WhoAsked() {
  const { user } = useSession();
  const leads = useReceivedReveals(user?.id ?? null);

  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>Who asked for your number</Text>

      {leads.isPending ? <ActivityIndicator /> : null}
      {leads.error ? (
        <>
          <Text style={styles.errorText}>{leads.error.message}</Text>
          <Pressable onPress={() => void leads.refetch()} style={styles.buttonQuiet} accessibilityRole="button">
            <Text style={styles.buttonQuietText}>Try again</Text>
          </Pressable>
        </>
      ) : null}

      {leads.data?.items.length === 0 ? (
        <Text style={styles.body}>
          Nobody yet. When someone reveals your number on a property or business you have listed,
          their name and number appear here.
        </Text>
      ) : null}

      {leads.data?.items.map((lead) => {
        const name = lead.buyerName ?? 'A buyer';
        return (
          <View key={lead.id} style={styles.revealRow}>
            <View style={styles.revealText}>
              <Text style={styles.revealName}>{name}</Text>
              <Text style={styles.revealPhone} selectable>
                {formatPhone(lead.buyerPhone)}
              </Text>
              <Text style={styles.hint}>Asked about {lead.subjectName || lead.subjectCode}</Text>
            </View>
            <Pressable
              style={styles.callButton}
              onPress={() => void Linking.openURL(`tel:${lead.buyerPhone}`)}
              accessibilityRole="button"
              accessibilityLabel={`Call ${name}`}
            >
              <Text style={styles.callText}>Call</Text>
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}

function RevealedNumbers() {
  const { user } = useSession();
  const reveals = useContactReveals(user?.id ?? null);

  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>Numbers you have revealed</Text>

      {reveals.isPending ? <ActivityIndicator /> : null}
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
  buttonDisabled: { backgroundColor: colors.placeholder },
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
    backgroundColor: colors.action,
    alignItems: 'center',
    justifyContent: 'center',
  },
  callText: { color: colors.onAction, fontFamily: fonts.bold, fontSize: 13 },
  signOut: {
    minHeight: 48,
    borderRadius: radius.control,
    borderColor: colors.control,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  signOutText: { color: colors.error, fontFamily: fonts.bold, fontSize: 14 },
});
