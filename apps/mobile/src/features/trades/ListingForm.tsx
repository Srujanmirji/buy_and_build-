import { useState } from 'react';
import { router } from 'expo-router';
import { AccessibilityInfo, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/features/ui/Button';
import { CutOut } from '@/features/ui/CutOut';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { StatusBarCover } from '@/features/ui/StatusBarCover';
import { StickyAction } from '@/features/ui/StickyAction';
import { TextField } from '@/features/ui/TextField';
import { pageEdge, radius, scale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { CountField, FixedTrade, TradeChoice } from './BusinessFields';
import { BusinessNameField } from './BusinessNameField';
import type { BusinessDraft } from './businessForm';
import { tradeCut } from './tradePhotos';

export const EMPTY_DRAFT: BusinessDraft = {
  businessName: '',
  category: '',
  about: '',
  locality: '',
  city: '',
  pincode: '',
  experienceYears: '',
  projectsCompleted: '',
};

interface BusinessFormProps {
  initial: BusinessDraft;
  /** Editing keeps the trade and says "Save changes". */
  isEdit: boolean;
  /** Sends the form. Resolves with what to fix, or null once it has been taken. */
  onSubmit: (draft: BusinessDraft) => Promise<string | null>;
}

/** List your business, and the same form filled in for changing one. */
export function ListingForm({ initial, isEdit, onSubmit }: BusinessFormProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const [draft, setDraft] = useState(initial);
  const [error, setError] = useState('');
  const [isPosting, setPosting] = useState(false);
  const set = (change: Partial<BusinessDraft>) =>
    setDraft((current) => ({ ...current, ...change }));

  const submit = async () => {
    setPosting(true);
    setError('');
    const problem = await onSubmit(draft);
    setPosting(false);
    if (problem === null) return;
    // Shown above the button, and spoken: a screen reader does not read text that merely appears.
    setError(problem);
    AccessibilityInfo.announceForAccessibility(problem);
  };

  const sides = { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right };

  return (
    <View style={[styles.screen, { backgroundColor: c.page }]}>
      {/* The footer rides up on Android's keyboard, so what is left here is what can be seen. */}
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        style={styles.screen}
        contentContainerStyle={styles.page}
        keyboardShouldPersistTaps="handled"
        // iPhone: the lower fields scroll above the keyboard, and a drag puts it away.
        automaticallyAdjustKeyboardInsets
        keyboardDismissMode="interactive"
      >
        <ScreenHeader
          leading="back"
          onLeading={() => (router.canGoBack() ? router.back() : router.replace('/sell'))}
          title={isEdit ? 'Edit your business' : 'List your business'}
          subtitle={
            isEdit ? 'Change any detail, then save.' : 'It will show in the Services section.'
          }
          tone="services"
          art={
            <View style={styles.art}>
              <CutOut name={tradeCut(draft.category) ?? 'electricianCut'} height={294 * scale} />
            </View>
          }
        />
        <View style={[styles.main, sides]}>
          <BusinessNameField
            value={draft.businessName}
            onChangeText={(businessName) => set({ businessName })}
            isDisabled={isPosting}
          />

          <View style={styles.group}>
            <SectionTitle title="Trade" variant="heading" />
            {isEdit ? (
              <FixedTrade trade={draft.category} />
            ) : (
              <TradeChoice
                value={draft.category}
                onChange={(category) => set({ category })}
                isDisabled={isPosting}
              />
            )}
          </View>

          <TextField
            label="About the business (optional)"
            value={draft.about}
            onChangeText={(about) => set({ about })}
            multiline
            multilineHeight={100}
            editable={!isPosting}
          />

          <Where draft={draft} set={set} isDisabled={isPosting} />

          <View style={[styles.experience, { backgroundColor: c.servicesPale }]}>
            <SectionTitle title="Your experience" variant="heading" note="Optional" />
            <View style={styles.pair}>
              <View style={styles.years}>
                <CountField
                  label="Years"
                  value={draft.experienceYears}
                  onChangeText={(experienceYears) => set({ experienceYears })}
                  maxLength={2}
                  isDisabled={isPosting}
                />
              </View>
              <View style={styles.projects}>
                <CountField
                  label="Projects completed"
                  value={draft.projectsCompleted}
                  onChangeText={(projectsCompleted) => set({ projectsCompleted })}
                  maxLength={6}
                  isDisabled={isPosting}
                />
              </View>
            </View>
          </View>
        </View>
      </ScrollView>
      <StatusBarCover tone="services" />
      <StickyAction>
        <View style={styles.footer}>
          {error ? (
            <Text style={[textStyles.body, { color: c.danger }]} accessibilityRole="alert">
              {error}
            </Text>
          ) : null}
          <Button
            label={isEdit ? 'Save changes' : 'List my business'}
            onPress={() => void submit()}
            isLoading={isPosting}
          />
          {/* The rating, the badge and the listing code are the server's: filling this in earns none of them. */}
          <Text style={[textStyles.caption, styles.note, { color: c.muted }]}>
            {isEdit
              ? 'Being listed is not being verified.'
              : 'Your business shows straight away.\nBeing listed is not being verified.'}
          </Text>
        </View>
      </StickyAction>
    </View>
  );
}

interface WhereProps {
  draft: BusinessDraft;
  set: (change: Partial<BusinessDraft>) => void;
  isDisabled: boolean;
}

function Where({ draft, set, isDisabled }: WhereProps) {
  return (
    <View style={styles.group}>
      <SectionTitle title="Where you work from" variant="heading" />
      <TextField
        label="Locality"
        value={draft.locality}
        onChangeText={(locality) => set({ locality })}
        editable={!isDisabled}
      />
      <View style={styles.pair}>
        <View style={styles.half}>
          <TextField
            label="City"
            value={draft.city}
            onChangeText={(city) => set({ city })}
            editable={!isDisabled}
          />
        </View>
        <View style={styles.half}>
          {/* Not optional: it is what places a business in an area. */}
          <TextField
            label="Pincode"
            value={draft.pincode}
            onChangeText={(text) => set({ pincode: text.replace(/\D/g, '').slice(0, 6) })}
            keyboardType="number-pad"
            maxLength={6}
            editable={!isDisabled}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  page: { paddingBottom: 24 },
  // Lifted to sit level with Back, as drawn; the header's foot cuts it off.
  art: { marginTop: -62 },
  main: { paddingTop: 24, gap: 28 },
  group: { gap: 14 },
  experience: {
    gap: 14,
    paddingVertical: 18,
    paddingHorizontal: 16,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  // By the bottom, so the boxes stay level when one label takes two lines.
  pair: { flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  half: { flex: 1 },
  years: { flex: 1 },
  projects: { flex: 1.35 },
  footer: { gap: 10 },
  note: { textAlign: 'center' },
});
