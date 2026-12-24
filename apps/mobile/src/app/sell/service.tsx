import { useState } from 'react';
import { Stack, router } from 'expo-router';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import type { ListProviderRequest } from '@buybuild/contracts/types';
import { ChoiceGroup } from '@/features/forms/ChoiceGroup';
import { buildBusiness } from '@/features/trades/businessForm';
import { TRADES } from '@/features/trades/providerDisplay';
import { PROVIDER_ALREADY_LISTED, listProvider } from '@/features/trades/trades.client';
import { ApiError } from '@/lib/api';
import { useKeyboardInset } from '@/lib/useKeyboardInset';
import { colors, fonts, radius } from '@/lib/theme';

type Trade = ListProviderRequest['category'];


/**
 * Lists a business in the trade directory.
 *
 * A plumber had no way onto a plumbing marketplace until the website grew this
 * form; the app had no way at all. One business per person per trade — a
 * second in the same category comes back naming the one that already exists.
 */
export default function ListService() {
  const [businessName, setBusinessName] = useState('');
  const keyboard = useKeyboardInset();
  const [category, setCategory] = useState<Trade | ''>('');
  const [about, setAbout] = useState('');
  const [locality, setLocality] = useState('');
  const [city, setCity] = useState('');
  const [pincode, setPincode] = useState('');
  const [experienceYears, setExperienceYears] = useState('');
  const [projectsCompleted, setProjectsCompleted] = useState('');
  const [error, setError] = useState('');
  const [isPosting, setIsPosting] = useState(false);

  /** Shown above the button, and spoken: a screen reader does not read text that merely appears. */
  const fail = (message: string) => {
    setError(message);
    AccessibilityInfo.announceForAccessibility(message);
  };

  const submit = async () => {
    const built = buildBusiness({
      businessName,
      category,
      about,
      locality,
      city,
      pincode,
      experienceYears,
      projectsCompleted,
    });
    if (!built.ok) return fail(built.error);

    setIsPosting(true);
    setError('');

    try {
      const provider = await listProvider(built.request);

      router.replace(`/sell/posted?code=${provider.listingCode}`);
    } catch (cause) {
      // Already listing this trade is an answer, not a fault — and the server
      // names the listing that already exists, so pass its words through.
      fail(
        cause instanceof ApiError && cause.code === PROVIDER_ALREADY_LISTED
          ? cause.message
          : cause instanceof Error
            ? cause.message
            : 'Could not list your business.',
      );
    } finally {
      setIsPosting(false);
    }
  };

  return (
    <ScrollView style={{ marginBottom: keyboard }} contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ headerShown: true, title: 'List your business' }} />

      <Text style={styles.label}>Business name</Text>
      <TextInput
        style={styles.input}
        value={businessName}
        onChangeText={setBusinessName}
        placeholderTextColor={colors.muted}
        placeholder="Sharma Plumbing Works"
        editable={!isPosting}
      />

      <ChoiceGroup
        label="Trade"
        choices={TRADES}
        value={category}
        onChange={setCategory}
        disabled={isPosting}
      />

      <Text style={styles.label}>About the business (optional)</Text>
      <TextInput
        style={[styles.input, styles.multiline]}
        value={about}
        onChangeText={setAbout}
        placeholderTextColor={colors.muted}
        placeholder="What you do, and what you are known for."
        multiline
        editable={!isPosting}
      />

      <Text style={styles.label}>Locality</Text>
      <TextInput
        style={styles.input}
        value={locality}
        onChangeText={setLocality}
        placeholderTextColor={colors.muted}
        placeholder="Vidyanagar"
        editable={!isPosting}
      />

      <Text style={styles.label}>City</Text>
      <TextInput
        style={styles.input}
        value={city}
        onChangeText={setCity}
        placeholderTextColor={colors.muted}
        placeholder="Hubballi"
        editable={!isPosting}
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
        editable={!isPosting}
      />

      <Text style={styles.label}>Years of experience (optional)</Text>
      <TextInput
        style={styles.input}
        value={experienceYears}
        onChangeText={(text) => setExperienceYears(text.replace(/\D/g, '').slice(0, 2))}
        placeholderTextColor={colors.muted}
        placeholder="12"
        keyboardType="number-pad"
        editable={!isPosting}
      />

      <Text style={styles.label}>Projects completed (optional)</Text>
      <TextInput
        style={styles.input}
        value={projectsCompleted}
        onChangeText={(text) => setProjectsCompleted(text.replace(/\D/g, '').slice(0, 6))}
        placeholderTextColor={colors.muted}
        placeholder="140"
        keyboardType="number-pad"
        editable={!isPosting}
      />

      {error !== '' && (
        <View style={styles.error} accessibilityRole="alert">
          <Text style={styles.errorText}>{error}</Text>
        </View>
      )}

      <Pressable
        style={[styles.button, isPosting && styles.busy]}
        onPress={() => void submit()}
        disabled={isPosting}
        accessibilityRole="button"
      >
        {isPosting ? (
          <ActivityIndicator color={colors.onAction} />
        ) : (
          <Text style={styles.buttonText}>List my business</Text>
        )}
      </Pressable>

      {/*
        The rating, the verified badge and the listing code are the server's.
        Saying so here stops the form implying that filling it in earns one.
      */}
      <Text style={styles.muted}>
        Your business appears in the directory straight away. Being listed is not being verified —
        the verified badge is added after a check, and nothing on this form grants it.
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, paddingBottom: 40, gap: 6, backgroundColor: colors.page },
  label: {
    fontSize: 11,
    fontFamily: fonts.bold,
    color: colors.muted,
    textTransform: 'uppercase',
    marginTop: 14,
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
  multiline: { minHeight: 88, textAlignVertical: 'top' },
  muted: { fontSize: 11, fontFamily: fonts.regular, color: colors.muted, lineHeight: 17, marginTop: 12 },
  button: {
    backgroundColor: colors.action,
    borderRadius: radius.control,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 20,
  },
  busy: { opacity: 0.7 },
  buttonText: { color: colors.onAction, fontFamily: fonts.bold, fontSize: 14 },
  error: { backgroundColor: colors.errorPale, borderColor: colors.errorLine, borderWidth: 1, borderRadius: radius.card, padding: 14, marginTop: 14 },
  errorText: { color: colors.error, fontFamily: fonts.bold, fontSize: 13 },
});
