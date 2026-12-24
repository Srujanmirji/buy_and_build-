import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import type { UserProfile } from '@buybuild/contracts/types';
import { useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { completeOnboarding } from '@/features/auth/onboarding.client';
import { MATERIALS_ORDERING } from '@/features/marketplace/materialsOrdering';
import { Button } from '@/features/ui/Button';
import { TextField } from '@/features/ui/TextField';
import { TextLink } from '@/features/ui/TextLink';
import { safeNext } from '@/lib/routeGuard';
import { useSession } from '@/lib/sessionContext';
import { useKeyboardInset } from '@/lib/useKeyboardInset';
import { pageEdge, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

/**
 * Shown once, straight after the first sign-in, and skippable.
 *
 * The same basic details as the website asks: name, email, and where you
 * are. It used to ask "what brings you here?" as well, and could not be left
 * without finishing it or signing out — so someone who came for one phone
 * number met a questionnaire first. The account screen asks again later.
 */
export default function OnboardingScreen() {
  const c = useColors();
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
      <Text style={[textStyles.title, { color: c.ink }]} accessibilityRole="header">
        A few details
      </Text>
      <Text style={[textStyles.body, styles.subtitle, { color: c.muted }]}>
        {MATERIALS_ORDERING
          ? 'So orders reach you and owners know who is calling.'
          : 'So sellers and owners know who is calling.'}{' '}
        You can change these on your account screen any time.
      </Text>

      <View style={styles.fields}>
        <TextField
          label="Your name"
          value={fullName}
          onChangeText={setFullName}
          placeholder="Full name"
          autoComplete="name"
          editable={!isBusy}
        />
        <TextField
          label="Email (optional)"
          value={email}
          onChangeText={setEmail}
          placeholder="name@example.com"
          autoComplete="email"
          keyboardType="email-address"
          autoCapitalize="none"
          editable={!isBusy}
        />
        <TextField label="City or district" value={city} onChangeText={setCity} placeholder="Hubballi" editable={!isBusy} />
        <TextField
          label="Pincode"
          value={pincode}
          onChangeText={(text) => setPincode(text.replace(/\D/g, '').slice(0, 6))}
          placeholder="580020"
          keyboardType="number-pad"
          maxLength={6}
          editable={!isBusy}
        />
        <TextField
          label="House, street and area (optional)"
          value={addressLine}
          onChangeText={setAddressLine}
          placeholder="12, 3rd Cross, Vidyanagar"
          autoComplete="street-address"
          maxLength={200}
          editable={!isBusy}
        />
      </View>

      {error !== '' ? (
        <Text style={[textStyles.caption, styles.error, { color: c.danger }]} accessibilityRole="alert" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}

      <View style={styles.action}>
        <Button label="Continue" onPress={() => void submit()} isLoading={isBusy} />
      </View>

      {/* Skipping leaves the account unfinished; nothing else is blocked. */}
      <View style={styles.skip}>
        <TextLink
          label="Skip for now"
          onPress={() => router.dismissTo((safeNext(next) ?? '/') as never, { withAnchor: true })}
          isDisabled={isBusy}
        />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { paddingTop: 16, paddingHorizontal: pageEdge, paddingBottom: 40 },
  subtitle: { marginTop: 4 },
  fields: { marginTop: 40, gap: 20 },
  error: { marginTop: 8 },
  action: { marginTop: 24 },
  skip: { marginTop: 8, alignItems: 'center' },
});
