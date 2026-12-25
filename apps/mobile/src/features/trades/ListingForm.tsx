import { useState, type ReactNode } from 'react';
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
import { useFieldInView } from '@/features/ui/useFieldInView';
import { pageEdge, radius, scale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { useKeyboardCover } from '@/lib/useKeyboardInset';
import { CountField, FixedTrade, TradeChoice } from './BusinessFields';
import { BusinessNameField } from './BusinessNameField';
import { keptFor, type BusinessDraft } from './businessForm';
import { OtherServices } from './OtherServices';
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
  /** Under the trade, when editing: the photos of its work. */
  work?: ReactNode;
}

/** List your business, and the same form filled in for changing one. */
export function ListingForm({ initial, isEdit, onSubmit, work }: BusinessFormProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  // Android's footer rides its own keyboard; iPhone's needs the whole page lifted.
  const cover = useKeyboardCover();
  const lifted = process.env.EXPO_OS === 'ios' ? cover : 0;
  const fieldInView = useFieldInView(lifted > 0);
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
    <View style={[styles.screen, { backgroundColor: c.page, paddingBottom: lifted }]}>
      {/* The footer rides up on the keyboard, so what is left here is what can be seen. */}
      <ScrollView
        {...fieldInView}
        contentInsetAdjustmentBehavior="automatic"
        style={styles.screen}
        contentContainerStyle={styles.page}
        keyboardShouldPersistTaps="handled"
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
              <CutOut name={tradeCut(draft.category) ?? 'electricianCut'} height={278 * scale} />
            </View>
          }
        />
        <View style={[styles.main, sides]}>
          <BusinessNameField
            onFocus={fieldInView.onLayout}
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
                onChange={(category) => set({ category, alsoCategories: keptFor(category, draft.alsoCategories) })}
                isDisabled={isPosting}
              />
            )}
            <OtherServices
              main={draft.category}
              value={draft.alsoCategories ?? []}
              onChange={(alsoCategories) => set({ alsoCategories })}
              isDisabled={isPosting}
            />
          </View>

          {work}

          <TextField
            label="About the business (optional)"
            onFocus={fieldInView.onLayout}
            value={draft.about}
            onChangeText={(about) => set({ about })}
            multiline
            multilineHeight={100}
            editable={!isPosting}
          />

          <Where draft={draft} set={set} isDisabled={isPosting} onFocus={fieldInView.onLayout} />

          <View style={[styles.experience, { backgroundColor: c.servicesPale }]}>
            <SectionTitle title="Your experience" variant="heading" note="Optional" />
            <View style={styles.pair}>
              <View style={styles.years}>
                <CountField
                  label="Years"
                  onFocus={fieldInView.onLayout}
                  value={draft.experienceYears}
                  onChangeText={(experienceYears) => set({ experienceYears })}
                  maxLength={2}
                  isDisabled={isPosting}
                />
              </View>
              <View style={styles.projects}>
                <CountField
                  label="Projects completed"
                  onFocus={fieldInView.onLayout}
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
      <StickyAction isLifted={lifted > 0}>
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
          {/* The rating, the badge and the listing code are the server's: filling this in earns none of them.
              Over a keyboard it would leave no room for the field being typed in. */}
          {lifted > 0 ? null : (
            <Text style={[textStyles.caption, styles.note, { color: c.muted }]}>
              {isEdit
                ? 'Being listed is not being verified.'
                : 'Your business shows straight away.\nBeing listed is not being verified.'}
            </Text>
          )}
        </View>
      </StickyAction>
    </View>
  );
}

interface WhereProps {
  draft: BusinessDraft;
  set: (change: Partial<BusinessDraft>) => void;
  isDisabled: boolean;
  onFocus: () => void;
}

function Where({ draft, set, isDisabled, onFocus }: WhereProps) {
  return (
    <View style={styles.group}>
      <SectionTitle title="Where you work from" variant="heading" />
      <TextField
        label="Locality"
        onFocus={onFocus}
        value={draft.locality}
        onChangeText={(locality) => set({ locality })}
        editable={!isDisabled}
      />
      <View style={styles.pair}>
        <View style={styles.half}>
          <TextField
            label="City"
            onFocus={onFocus}
            value={draft.city}
            onChangeText={(city) => set({ city })}
            editable={!isDisabled}
          />
        </View>
        <View style={styles.half}>
          {/* Not optional: it is what places a business in an area. */}
          <TextField
            label="Pincode"
            onFocus={onFocus}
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
