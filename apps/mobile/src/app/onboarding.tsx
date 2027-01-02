import { useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import type { UserProfile } from '@buybuild/contracts/types';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { aboutYouProblem, type AboutYou } from '@/features/account/aboutYou';
import { isCramped } from '@/features/account/layoutRules';
import { ColourTop } from '@/features/auth/ColourTop';
import { completeOnboarding } from '@/features/auth/onboarding.client';
import { MATERIALS_ORDERING } from '@/features/marketplace/materialsOrdering';
import { lookupPincode } from '@/features/estate/estate.client';
import { Field } from '@/features/estate/post/fields';
import { Button } from '@/features/ui/Button';
import { Icon } from '@/features/ui/Icon';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { StatusBarCover, useScrolled } from '@/features/ui/StatusBarCover';
import { StickyAction } from '@/features/ui/StickyAction';
import { ApiError } from '@/lib/api';
import { safeNext } from '@/lib/routeGuard';
import { useFieldInView } from '@/features/ui/useFieldInView';
import { useSession } from '@/lib/sessionContext';
import { useAnnounce } from '@/lib/useAnnounce';
import { useKeyboardCover } from '@/lib/useKeyboardInset';
import { pageEdge, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';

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
  // Android's footer rides its own keyboard; iPhone's needs the whole page lifted.
  const cover = useKeyboardCover();
  const lifted = process.env.EXPO_OS === 'ios' ? cover : 0;
  const insets = useSafeAreaInsets();
  const { width, fontScale } = useWindowDimensions();
  const isStacked = isCramped(width, fontScale);
  const { isScrolled, scrolling } = useScrolled();
  const fieldInView = useFieldInView(lifted > 0);
  const showField = fieldInView.onLayout;
  const { next } = useLocalSearchParams<{ next?: string }>();
  const [fullName, setFullName] = useState(user?.fullName ?? '');
  const [email, setEmail] = useState('');
  const [addressLine, setAddressLine] = useState('');
  const [city, setCity] = useState('');
  const [pincode, setPincode] = useState('');
  const nameField = useRef<TextInput>(null);
  const emailField = useRef<TextInput>(null);
  const cityField = useRef<TextInput>(null);
  const pincodeField = useRef<TextInput>(null);
  /** What to fix, and the field it sits under; of the server's refusals only a taken email names one. */
  const [problem, setProblem] = useState<{ message: string; field?: keyof AboutYou } | null>(null);
  useAnnounce(problem?.message ?? '');
  const errorFor = (field: keyof AboutYou) => (problem?.field === field ? problem.message : undefined);
  // The field being fixed stops being flagged; a new problem waits for Continue.
  const edit = (field: keyof AboutYou, set: (text: string) => void) => (text: string) => {
    set(text);
    setProblem((found) => (found?.field === field ? null : found));
  };
  const [isBusy, setIsBusy] = useState(false);

  const isPincode = /^[1-9][0-9]{5}$/.test(pincode);
  // Only says the place is right; an unknown pincode is still accepted.
  const place = useQuery({ queryKey: ['pincode-place', pincode], queryFn: ({ signal }) => lookupPincode(pincode, signal), enabled: isPincode, retry: false }).data;

  const submit = async () => {
    const found = aboutYouProblem({ fullName, email, city, pincode });
    if (found) {
      // The field may be behind the keyboard: focusing it scrolls the page to it.
      ({ fullName: nameField, email: emailField, city: cityField, pincode: pincodeField })[found.field].current?.focus();
      return setProblem(found);
    }

    setIsBusy(true);
    setProblem(null);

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
      setProblem({
        message: cause instanceof Error ? cause.message : 'Something went wrong.',
        field: cause instanceof ApiError && cause.code === 'EMAIL_TAKEN' ? 'email' : undefined,
      });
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
    <View style={[styles.fill, { backgroundColor: c.surface, paddingBottom: lifted }]}>
      <ScrollView
        style={styles.fill}
        contentContainerStyle={styles.page}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        {...fieldInView}
        onScroll={(event) => {
          fieldInView.onScroll(event);
          scrolling.onScroll(event);
        }}
      >
        <ColourTop
          leading="close"
          onLeading={skip}
          title="About you"
          message={MATERIALS_ORDERING ? 'So owners know who is calling, and orders reach you.' : 'So owners and shops know who is calling.'}
          picture="houseCut"
        />

        <View style={sides}>
          <OverlapCard padding={16}>
            <View style={styles.fields}>
              <Field
                error={errorFor('fullName')}
                ref={nameField}
                label="Your name"
                value={fullName}
                onChangeText={edit('fullName', setFullName)}
                placeholder="Full name"
                autoComplete="name"
                editable={!isBusy}
                onFocus={showField}
                {...GOES_ON}
                onSubmitEditing={() => emailField.current?.focus()}
              />
              <Field
                error={errorFor('email')}
                ref={emailField}
                label="Email, if you like"
                value={email}
                onChangeText={edit('email', setEmail)}
                placeholder="name@example.com"
                autoComplete="email"
                keyboardType="email-address"
                autoCapitalize="none"
                editable={!isBusy}
                onFocus={showField}
                {...GOES_ON}
                onSubmitEditing={() => cityField.current?.focus()}
              />
              <View style={isStacked ? styles.fields : styles.pair}>
                <View style={!isStacked && styles.half}>
                  <Field
                    error={errorFor('city')}
                    ref={cityField}
                    label="City"
                    accessibilityLabel="City or district"
                    value={city}
                    onChangeText={edit('city', setCity)}
                    placeholder="e.g. Hubballi"
                    editable={!isBusy}
                    onFocus={showField}
                    {...GOES_ON}
                    onSubmitEditing={() => pincodeField.current?.focus()}
                  />
                </View>
                <View style={!isStacked && styles.half}>
                  <Field
                    error={errorFor('pincode')}
                    ref={pincodeField}
                    label="Pincode"
                    value={pincode}
                    onChangeText={edit('pincode', (text) => setPincode(text.replace(/\D/g, '').slice(0, 6)))}
                    placeholder="580020"
                    keyboardType="number-pad"
                    maxLength={6}
                    editable={!isBusy}
                    onFocus={showField}
                    // iPhone's number keyboard has no return key: this puts a Done button above it.
                    returnKeyType="done"
                  />
                </View>
              </View>
              {place ? (
                <View style={styles.place} accessibilityLiveRegion="polite">
                  <Icon name="check" size={18} color={c.good} />
                  <Text style={[textStyles.noteStrong, styles.fill, { color: c.good }]}>{`${pincode} is in ${place.city ?? place.district}`}</Text>
                </View>
              ) : null}
              <Field
                label="House, street and area, if you like"
                value={addressLine}
                onChangeText={setAddressLine}
                placeholder="12, 3rd Cross, Vidyanagar"
                autoComplete="street-address"
                maxLength={200}
                editable={!isBusy}
                onFocus={showField}
                returnKeyType="done"
              />
            </View>
          </OverlapCard>
          <View style={styles.note}>
            <Icon name="eye" color={c.accent} />
            <Text style={[textStyles.body, styles.fill, { color: c.muted }]}>
              Sellers and owners see your name when you contact them. You can change these in the You tab any time.
            </Text>
          </View>
        </View>
      </ScrollView>
      <StatusBarCover isShown={isScrolled} />
      <StickyAction isLifted={lifted > 0}>
        <View style={styles.foot}>
          {problem ? (
            <Text style={[textStyles.noteStrong, { color: c.danger }]} accessibilityRole="alert" accessibilityLiveRegion="polite">
              {problem.message}
            </Text>
          ) : null}
          <View style={styles.buttons}>
            <View>
              <Button label="Skip" accessibilityLabel="Skip for now" variant="secondary" onPress={skip} disabled={isBusy} />
            </View>
            <View style={styles.fill}>
              <Button label="Continue" onPress={() => void submit()} isLoading={isBusy} />
            </View>
          </View>
        </View>
      </StickyAction>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, minWidth: 0 },
  page: { paddingBottom: PAGE_END },
  fields: { gap: 16 },
  pair: { flexDirection: 'row', gap: 10 },
  half: { flex: 1, minWidth: 0 },
  place: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: -6 },
  note: { flexDirection: 'row', gap: 12, paddingTop: 16 },
  foot: { gap: 8 },
  buttons: { flexDirection: 'row', gap: 10 },
});
