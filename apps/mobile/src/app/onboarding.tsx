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
import { router, useLocalSearchParams } from 'expo-router';
import { completeOnboarding } from '@/features/auth/onboarding.client';
import { safeNext } from '@/lib/routeGuard';
import { useSession } from '@/lib/sessionContext';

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
      setUser(session.user);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Something went wrong.');
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
      <Text style={styles.title}>A few details</Text>
      <Text style={styles.subtitle}>
        So orders reach you and owners know who is calling. You can change these on your account
        screen any time.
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
        placeholder="Full name"
        autoComplete="name"
        editable={!isBusy}
      />

      <Text style={styles.label}>Email (optional)</Text>
      <TextInput
        style={styles.input}
        value={email}
        onChangeText={setEmail}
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
        placeholder="Hubballi"
        editable={!isBusy}
      />

      <Text style={styles.label}>Pincode</Text>
      <TextInput
        style={styles.input}
        value={pincode}
        onChangeText={(text) => setPincode(text.replace(/\D/g, '').slice(0, 6))}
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
        {isBusy ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>Continue</Text>}
      </Pressable>

      {/* Skipping leaves the account unfinished; nothing else is blocked. */}
      <Pressable
        onPress={() => router.replace((safeNext(next) ?? '/') as never)}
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
  page: { padding: 24, paddingTop: 72, gap: 10, backgroundColor: '#f8fafc' },
  title: { fontSize: 30, fontWeight: '800', color: '#0f172a' },
  subtitle: { fontSize: 13, color: '#64748b', lineHeight: 19, marginBottom: 6 },
  label: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748b',
    textTransform: 'uppercase',
    marginTop: 12,
  },
  input: {
    backgroundColor: '#fff',
    borderColor: '#cbd5e1',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 14,
    fontSize: 16,
    color: '#0f172a',
  },
  button: {
    backgroundColor: '#0f172a',
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 20,
  },
  buttonBusy: { opacity: 0.7 },
  buttonText: { color: '#fff', fontWeight: '800', fontSize: 14 },
  link: { color: '#475569', fontWeight: '700', fontSize: 12, textAlign: 'center', paddingVertical: 12 },
  error: { backgroundColor: '#fff1f2', borderColor: '#fecdd3', borderWidth: 1, borderRadius: 12, padding: 14 },
  errorText: { color: '#9f1239', fontWeight: '700', fontSize: 13 },
});
