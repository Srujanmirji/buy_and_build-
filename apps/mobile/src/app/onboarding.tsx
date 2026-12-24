import { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import type { UserProfile } from '@buybuild/contracts/types';
import { useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { completeOnboarding } from '@/features/auth/onboarding.client';
import { MATERIALS_ORDERING } from '@/features/marketplace/materialsOrdering';
import { safeNext } from '@/lib/routeGuard';
import { useSession } from '@/lib/sessionContext';
import { useKeyboardInset } from '@/lib/useKeyboardInset';
import { colors, fonts, radius } from '@/lib/theme';

/**
 * Shown once, straight after the first sign-in, and skippable.
 *
 * The same basic details as the website asks: name, email, and where you
 * are. It used to ask "what brings you here?" as well, and could not be left
 * without finishing it or signing out — so someone who came for one phone
 * number met a questionnaire first. The account screen asks again later.
 */
export default function OnboardingScreen() {
  const { user, setUser } = useSession();
  const queryClient = useQueryClient();
  const keyboard = useKeyboardInset();
  // No header here, so nothing else keeps the text from scrolling behind the clock.
  const { top } = useSafeAreaInsets();
  const { next } = useLocalSearchParams<{ next?: string }>();
  const [fullName, setFullName] = useState(user?.fullName ?? '');
  const [email, setEmail] = useState('');
  const [addressLine, setAddressLine] = useState('');
  const [city, setCity] = useState('');
  const [pincode, setPincode] = useState('');
  const [error, setError] = useState('');
  const [isBusy, setIsBusy] = useState(false);

  const submit = async () => {
    if (fullName.trim().length < 2) return setError('Please enter your name.');
    if (city.trim() === '') return setError('Please enter your city or district.');
    if (!/^[1-9][0-9]{5}$/.test(pincode)) return setError('Enter a 6-digit pincode.');
    if (email.trim() !== '' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      return setError('Enter an email like name@example.com, or leave it empty.');
    }

    setIsBusy(true);
    setError('');

    try {
      // The guard reads `isOnboarded` off the user, so the returned one — not
      // the one we sent — is what lets this screen close.
      const session = await completeOnboarding({
        fullName: fullName.trim(),
        city: city.trim(),
        pincode,
        ...(email.trim() ? { email: email.trim() } : {}),
        ...(addressLine.trim() ? { addressLine: addressLine.trim() } : {}),
      });
      // The account screen behind this one read the profile before there was a
      // name: put it in now, then fetch the rest.
      const { id, fullName: savedName } = session.user;
      queryClient.setQueryData<UserProfile>(['profile', id], (old) => old && { ...old, fullName: savedName });
      void queryClient.invalidateQueries({ queryKey: ['profile', id] });
      setUser(session.user);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Something went wrong.');
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <ScrollView style={{ marginTop: top, marginBottom: keyboard }} contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
      <Text style={styles.title}>A few details</Text>
      <Text style={styles.subtitle}>
        {MATERIALS_ORDERING
          ? 'So orders reach you and owners know who is calling.'
          : 'So sellers and owners know who is calling.'}{' '}
        You can change these on your account screen any time.
      </Text>

      {error !== '' && (
        <View style={styles.error} accessibilityRole="alert">
          <Text style={styles.errorText}>{error}</Text>
        </View>
      )}

      <Text style={styles.label}>Your name</Text>
      <TextInput
        style={styles.input}
        value={fullName}
        onChangeText={setFullName}
        placeholderTextColor={colors.muted}
        placeholder="Full name"
        autoComplete="name"
        editable={!isBusy}
      />

      <Text style={styles.label}>Email (optional)</Text>
      <TextInput
        style={styles.input}
        value={email}
        onChangeText={setEmail}
        placeholderTextColor={colors.muted}
        placeholder="name@example.com"
        autoComplete="email"
        keyboardType="email-address"
        autoCapitalize="none"
        editable={!isBusy}
      />

      <Text style={styles.label}>City or district</Text>
      <TextInput
        style={styles.input}
        value={city}
        onChangeText={setCity}
        placeholderTextColor={colors.muted}
        placeholder="Hubballi"
        editable={!isBusy}
      />

      <Text style={styles.label}>Pincode</Text>
      <TextInput
        style={styles.input}
        value={pincode}
        onChangeText={(text) => setPincode(text.replace(/\D/g, '').slice(0, 6))}
        placeholderTextColor={colors.muted}
        placeholder="580020"
        keyboardType="number-pad"
        maxLength={6}
        editable={!isBusy}
      />

      <Text style={styles.label}>House, street and area (optional)</Text>
      <TextInput
        style={styles.input}
        value={addressLine}
        onChangeText={setAddressLine}
        placeholderTextColor={colors.muted}
        placeholder="12, 3rd Cross, Vidyanagar"
        autoComplete="street-address"
        maxLength={200}
        editable={!isBusy}
      />

      <Pressable
        style={[styles.button, isBusy && styles.buttonBusy]}
        onPress={() => void submit()}
        disabled={isBusy}
        accessibilityRole="button"
      >
        {isBusy ? <ActivityIndicator color={colors.onAction} /> : <Text style={styles.buttonText}>Continue</Text>}
      </Pressable>

      {/* Skipping leaves the account unfinished; nothing else is blocked. */}
      <Pressable
        onPress={() => router.dismissTo((safeNext(next) ?? '/') as never, { withAnchor: true })}
        disabled={isBusy}
        accessibilityRole="button"
        style={styles.skip}
      >
        <Text style={styles.link}>Skip for now</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  skip: { minHeight: 44, justifyContent: 'center' },
  page: { padding: 24, paddingTop: 32, gap: 10, backgroundColor: colors.page },
  title: { fontSize: 30, fontFamily: fonts.heading, color: colors.ink },
  subtitle: { fontSize: 13, fontFamily: fonts.regular, color: colors.muted, lineHeight: 19, marginBottom: 6 },
  label: {
    fontSize: 11,
    fontFamily: fonts.bold,
    color: colors.muted,
    textTransform: 'uppercase',
    marginTop: 12,
  },
  input: {
    backgroundColor: colors.surface,
    borderColor: colors.control,
    borderWidth: 1,
    borderRadius: radius.control,
    paddingHorizontal: 14,
    paddingVertical: 14,
    fontSize: 16, fontFamily: fonts.regular,
    color: colors.ink,
  },
  button: {
    backgroundColor: colors.action,
    borderRadius: radius.control,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 20,
  },
  buttonBusy: { opacity: 0.7 },
  buttonText: { color: colors.onAction, fontFamily: fonts.bold, fontSize: 14 },
  link: { color: colors.muted, fontFamily: fonts.bold, fontSize: 12, textAlign: 'center', paddingVertical: 12 },
  error: { backgroundColor: colors.errorPale, borderColor: colors.errorLine, borderWidth: 1, borderRadius: radius.card, padding: 14 },
  errorText: { color: colors.error, fontFamily: fonts.bold, fontSize: 13 },
});
