import { useState } from 'react';
import { Stack, router } from 'expo-router';
import { AccessibilityInfo, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { ListProviderRequest } from '@buybuild/contracts/types';
import { BusinessNameField } from '@/features/trades/BusinessNameField';
import { buildBusiness } from '@/features/trades/businessForm';
import { TRADES } from '@/features/trades/tradeList';
import { PROVIDER_ALREADY_LISTED, listProvider } from '@/features/trades/trades.client';
import { Button } from '@/features/ui/Button';
import { Chip } from '@/features/ui/Chip';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { StickyAction } from '@/features/ui/StickyAction';
import { TextField } from '@/features/ui/TextField';
import { TextLink } from '@/features/ui/TextLink';
import { StatusBarCover } from '@/features/ui/StatusBarCover';
import { ApiError } from '@/lib/api';
import { pageEdge, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

type Trade = ListProviderRequest['category'];

/**
 * Lists a business in the trade directory.
 *
 * A plumber had no way onto a plumbing marketplace until the website grew this
 * form; the app had no way at all. One business per person per trade — a
 * second in the same category comes back naming the one that already exists.
 */
export default function ListService() {
  const c = useColors();
  const [businessName, setBusinessName] = useState('');
  const [category, setCategory] = useState<Trade | ''>('');
  const [about, setAbout] = useState('');
  const [locality, setLocality] = useState('');
  const [city, setCity] = useState('');
  const [pincode, setPincode] = useState('');
  const [experienceYears, setExperienceYears] = useState('');
  const [projectsCompleted, setProjectsCompleted] = useState('');
  const [error, setError] = useState('');
  const [isPosting, setIsPosting] = useState(false);
  const [showsAllTrades, setShowsAllTrades] = useState(false);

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
    <View style={[styles.screen, { backgroundColor: c.page }]}>
      <Stack.Screen options={{ title: 'List your business', headerShown: false }} />
      {/* The footer rides up on Android's keyboard, so what is left here is what can be seen. */}
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        style={styles.scroll}
        contentContainerStyle={styles.page}
        keyboardShouldPersistTaps="handled"
      >
        <ScreenHeader leading="back" title="List your business" subtitle="It will show in the Services section." />
        <View style={styles.main}>
          <BusinessNameField value={businessName} onChangeText={setBusinessName} isDisabled={isPosting} />

          <View style={styles.group}>
            <SectionTitle title="Trade" variant="heading" />
            <View style={styles.chips}>
              {(showsAllTrades ? TRADES : TRADES.slice(0, 4)).map((trade) => (
                <Chip
                  key={trade.code}
                  label={trade.one}
                  isSelected={trade.code === category}
                  onPress={() => {
                    if (!isPosting) setCategory(trade.code);
                  }}
                />
              ))}
            </View>
            {showsAllTrades ? null : <TextLink label="Show all trades" onPress={() => setShowsAllTrades(true)} />}
          </View>

          <TextField
            label="About the business (optional)"
            value={about}
            onChangeText={setAbout}
            multiline
            multilineHeight={112}
            editable={!isPosting}
          />

          <View style={styles.group}>
            <SectionTitle title="Where you work from" variant="heading" />
            <View style={styles.fields}>
              <TextField label="Locality" value={locality} onChangeText={setLocality} editable={!isPosting} />
              <View style={styles.pair}>
                <View style={styles.half}>
                  <TextField label="City" value={city} onChangeText={setCity} editable={!isPosting} />
                </View>
                <View style={styles.half}>
                  {/* Not optional, though the design says so: it is what places a business in an area. */}
                  <TextField
                    label="Pincode"
                    value={pincode}
                    onChangeText={(text) => setPincode(text.replace(/\D/g, '').slice(0, 6))}
                    keyboardType="number-pad"
                    maxLength={6}
                    editable={!isPosting}
                  />
                </View>
              </View>
            </View>
          </View>

          <View style={styles.group}>
            <SectionTitle title="Your experience" variant="heading" note="Optional" />
            <View style={styles.pair}>
              <View style={styles.half}>
                <TextField
                  label="Years"
                  accessibilityLabel="Years of experience, optional"
                  value={experienceYears}
                  onChangeText={(text) => setExperienceYears(text.replace(/\D/g, '').slice(0, 2))}
                  keyboardType="number-pad"
                  editable={!isPosting}
                />
              </View>
              <View style={styles.half}>
                <TextField
                  label="Projects completed"
                  accessibilityLabel="Projects completed, optional"
                  value={projectsCompleted}
                  onChangeText={(text) => setProjectsCompleted(text.replace(/\D/g, '').slice(0, 6))}
                  keyboardType="number-pad"
                  editable={!isPosting}
                />
              </View>
            </View>
          </View>

          {/*
            The rating, the verified badge and the listing code are the server's.
            Saying so here stops the form implying that filling it in earns one.
          */}
          <Text style={[textStyles.caption, { color: c.muted }]}>
            Your business appears in the directory straight away. Being listed is not being verified: the verified badge is
            added after a check, and nothing on this form grants it.
          </Text>
        </View>
      </ScrollView>
      <StatusBarCover />
      <StickyAction>
        <View style={styles.footer}>
          {error ? (
            <Text style={[textStyles.body, { color: c.danger }]} accessibilityRole="alert">
              {error}
            </Text>
          ) : null}
          <Button label="List my business" onPress={() => void submit()} isLoading={isPosting} />
        </View>
      </StickyAction>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  scroll: { flex: 1 },
  page: { paddingBottom: 24 },
  main: { paddingTop: 32, paddingHorizontal: pageEdge, gap: 44 },
  group: { gap: 14 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  fields: { gap: 20 },
  // By the bottom, so the boxes stay level when one label takes two lines.
  pair: { flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  half: { flex: 1 },
  footer: { gap: 12 },
});
