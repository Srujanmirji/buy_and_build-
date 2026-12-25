import { useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import type { UserProfile } from '@buybuild/contracts/types';
import { useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { HeaderHouse } from '@/features/auth/HeaderHouse';
import { completeOnboarding } from '@/features/auth/onboarding.client';
import { MATERIALS_ORDERING } from '@/features/marketplace/materialsOrdering';
import { Button } from '@/features/ui/Button';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { StatusBarCover, useScrolled } from '@/features/ui/StatusBarCover';
import { TextField } from '@/features/ui/TextField';
import { TextLink } from '@/features/ui/TextLink';
import { safeNext } from '@/lib/routeGuard';
import { useSession } from '@/lib/sessionContext';
import { useBottomInset } from '@/lib/useBottomInset';
import { useKeyboardInset } from '@/lib/useKeyboardInset';
import { pageEdge, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

/** How far the card reaches up into the header, over the foot of the house. */
const LIFT = 56;
const PAGE_END = 32;

/** The keyboard's return key goes on to the next field, and the keyboard stays up. */
const GOES_ON = { returnKeyType: 'next', submitBehavior: 'submit' } as const;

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
  const insets = useSafeAreaInsets();
  const bottomInset = useBottomInset();
  const { isScrolled, scrolling } = useScrolled();
  const { next } = useLocalSearchParams<{ next?: string }>();
  const [fullName, setFullName] = useState(user?.fullName ?? '');
  const [email, setEmail] = useState('');
  const [addressLine, setAddressLine] = useState('');
  const [city, setCity] = useState('');
  const [pincode, setPincode] = useState('');
  const emailField = useRef<TextInput>(null);
  const cityField = useRef<TextInput>(null);
  const pincodeField = useRef<TextInput>(null);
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

  // Skipping leaves the account unfinished; nothing else is blocked.
  const skip = () => {
    if (!isBusy) router.dismissTo((safeNext(next) ?? '/') as never, { withAnchor: true });
  };
  const sides = { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right };

  return (
    <View style={[styles.fill, { backgroundColor: c.page }]}>
      <ScrollView
        style={{ marginBottom: keyboard }}
        contentContainerStyle={{ paddingBottom: PAGE_END + bottomInset }}
        contentInsetAdjustmentBehavior="automatic"
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        {...scrolling}
      >
        <ScreenHeader
          tone="properties"
          leading="close"
          onLeading={skip}
          title="A few details"
          subtitle={
            MATERIALS_ORDERING
              ? 'So orders reach you. Sellers and owners see your name when you contact them. You can change these in Account any time.'
              : 'Sellers and owners see your name when you contact them. You can change these in Account any time.'
          }
          overlap={LIFT}
        >
          <HeaderHouse space={90} width={268} />
        </ScreenHeader>

        <View style={sides}>
          <OverlapCard lift={LIFT}>
            <View style={styles.fields}>
              <TextField
                label="Your name"
                value={fullName}
                onChangeText={setFullName}
                placeholder="Full name"
                autoComplete="name"
                editable={!isBusy}
                {...GOES_ON}
                onSubmitEditing={() => emailField.current?.focus()}
              />
              <TextField
                ref={emailField}
                label="Email (optional)"
                value={email}
                onChangeText={setEmail}
                placeholder="name@example.com"
                autoComplete="email"
                keyboardType="email-address"
                autoCapitalize="none"
                editable={!isBusy}
                {...GOES_ON}
                onSubmitEditing={() => cityField.current?.focus()}
              />
              <TextField
                ref={cityField}
                label="City or district"
                value={city}
                onChangeText={setCity}
                placeholder="Hubballi"
                editable={!isBusy}
                {...GOES_ON}
                onSubmitEditing={() => pincodeField.current?.focus()}
              />
              <TextField
                ref={pincodeField}
                label="Pincode"
                value={pincode}
                onChangeText={(text) => setPincode(text.replace(/\D/g, '').slice(0, 6))}
                placeholder="580020"
                keyboardType="number-pad"
                maxLength={6}
                editable={!isBusy}
                // iPhone's number keyboard has no return key: this puts a Done button above it.
                returnKeyType="done"
              />
              <TextField
                label="House, street and area (optional)"
                value={addressLine}
                onChangeText={setAddressLine}
                placeholder="12, 3rd Cross, Vidyanagar"
                autoComplete="street-address"
                maxLength={200}
                editable={!isBusy}
                returnKeyType="done"
              />
            </View>
          </OverlapCard>

          <View style={styles.action}>
            {error !== '' ? (
              <Text style={[textStyles.noteStrong, { color: c.danger }]} accessibilityRole="alert" accessibilityLiveRegion="polite">
                {error}
              </Text>
            ) : null}
            <Button label="Continue" onPress={() => void submit()} isLoading={isBusy} />
          </View>

          <View style={styles.skip}>
            <TextLink label="Skip for now" variant="low" onPress={skip} isDisabled={isBusy} />
          </View>
        </View>
      </ScrollView>
      <StatusBarCover isShown={isScrolled} tone="properties" />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  fields: { gap: 16 },
  action: { paddingTop: 20, gap: 8 },
  skip: { marginTop: 6, alignItems: 'center' },
});
