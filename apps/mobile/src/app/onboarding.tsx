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
import type { CompleteOnboardingRequest } from '@buybuild/contracts/types';
import { completeOnboarding } from '@/features/auth/onboarding.client';
import { useSession } from '@/lib/sessionContext';

type BuyerRole = CompleteOnboardingRequest['buyerRole'];

/**
 * The four kinds of person the marketplace sorts itself for.
 *
 * The copy is the website's, shortened for a phone. It is duplicated rather
 * than shared: two words of product copy is not worth a shared package that
 * both a Vite app and React Native have to agree on. If a third surface
 * appears, that changes.
 */
const ROLES: { id: BuyerRole; title: string; subtitle: string }[] = [
  { id: 'home_builder', title: 'Building a home', subtitle: 'Constructing or renovating your own house' },
  { id: 'contractor_pro', title: 'Contractor or engineer', subtitle: 'Running sites, buying in bulk' },
  { id: 'property_investor', title: 'Buying property', subtitle: 'Land, homes or commercial units' },
  { id: 'service_seeker', title: 'Hiring a tradesperson', subtitle: 'Electricians, plumbers, painters' },
];

/**
 * Compulsory once you have signed in.
 *
 * Four answers, not the website's five steps: name, what you are here for,
 * and where you are. Delivery speed, categories, GST and WhatsApp are all
 * optional on the endpoint, and asking for them on a phone before anyone has
 * seen a single price is how people abandon a sign-up.
 *
 * There are two ways off this screen — finish it, or sign out — so the guard
 * that sends people here redirects rather than traps.
 */
export default function OnboardingScreen() {
  const { user, setUser, signOut } = useSession();
  const [role, setRole] = useState<BuyerRole>('home_builder');
  const [fullName, setFullName] = useState(user?.fullName ?? '');
  const [city, setCity] = useState('');
  const [pincode, setPincode] = useState('');
  const [error, setError] = useState('');
  const [isBusy, setIsBusy] = useState(false);

  const submit = async () => {
    if (fullName.trim().length < 2) return setError('Please enter your name.');
    if (city.trim() === '') return setError('Please enter your city or district.');
    if (!/^[1-9][0-9]{5}$/.test(pincode)) return setError('Enter a 6-digit pincode.');

    setIsBusy(true);
    setError('');

    try {
      // The guard reads `isOnboarded` off the user, so the returned one — not
      // the one we sent — is what lets this screen close.
      const session = await completeOnboarding({
        buyerRole: role,
        fullName: fullName.trim(),
        city: city.trim(),
        pincode,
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
        So the prices, delivery times and listings you see are the ones near you.
      </Text>

      {error !== '' && (
        <View style={styles.error} accessibilityRole="alert">
          <Text style={styles.errorText}>{error}</Text>
        </View>
      )}

      <Text style={styles.label}>What brings you here?</Text>
      {ROLES.map((option) => {
        const isChosen = option.id === role;

        return (
          <Pressable
            key={option.id}
            style={[styles.role, isChosen && styles.roleChosen]}
            onPress={() => setRole(option.id)}
            accessibilityRole="radio"
            accessibilityState={{ selected: isChosen }}
          >
            <Text style={styles.roleTitle}>{option.title}</Text>
            <Text style={styles.roleSubtitle}>{option.subtitle}</Text>
          </Pressable>
        );
      })}

      <Text style={styles.label}>Your name</Text>
      <TextInput
        style={styles.input}
        value={fullName}
        onChangeText={setFullName}
        placeholder="Full name"
        autoComplete="name"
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

      <Pressable
        style={[styles.button, isBusy && styles.buttonBusy]}
        onPress={() => void submit()}
        disabled={isBusy}
        accessibilityRole="button"
      >
        {isBusy ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>Continue</Text>}
      </Pressable>

      <Pressable onPress={() => void signOut()} disabled={isBusy} accessibilityRole="button">
        <Text style={styles.link}>Sign out</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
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
  role: {
    backgroundColor: '#fff',
    borderColor: '#cbd5e1',
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    gap: 2,
  },
  roleChosen: { borderColor: '#0f172a', borderWidth: 2 },
  roleTitle: { fontSize: 14, fontWeight: '700', color: '#0f172a' },
  roleSubtitle: { fontSize: 12, color: '#64748b' },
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
