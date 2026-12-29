import { useEffect, useEffectEvent, useState } from 'react';
import { router } from 'expo-router';
import { AccessibilityInfo, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useUnsavedChangesGuard } from '@/features/account/unsavedChanges';
import { Field, FieldError } from '@/features/estate/post/fields';
import { Button } from '@/features/ui/Button';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { StatusBarCover } from '@/features/ui/StatusBarCover';
import { StickyAction } from '@/features/ui/StickyAction';
import { useScrollIntoView } from '@/features/ui/useFieldInView';
import { useReduceMotion } from '@/lib/motion';
import { useSession } from '@/lib/sessionContext';
import { pageEdge, radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { useKeyboardCover } from '@/lib/useKeyboardInset';
import { CountField, FixedTrade, TradeChoice } from './BusinessFields';
import {
  hasBusinessChanges,
  keptFor,
  type BusinessDraft,
  type BusinessProblem,
} from './businessForm';
import { IconRow, RowsCard } from './IconRow';
import { OtherServices } from './OtherServices';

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
  onSubmit: (draft: BusinessDraft) => Promise<BusinessProblem | null>;
  /** Leaves the page after a send that was taken, once the discard question is off. */
  onDone?: () => void;
  /** What a blank form holds, when `initial` is something kept from before: that counts as typed. */
  blank?: BusinessDraft;
  /** Told of each change, to keep it. */
  onChange?: (draft: BusinessDraft) => void;
  onDiscard?: () => void;
}

/** List your business, and the same form filled in for changing one. */
export function ListingForm({
  initial,
  isEdit,
  onSubmit,
  onDone,
  blank,
  onChange,
  onDiscard,
}: BusinessFormProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  // Android's footer rides its own keyboard; iPhone's needs the whole page lifted.
  const cover = useKeyboardCover();
  const lifted = process.env.EXPO_OS === 'ios' ? cover : 0;
  const { scrollProps: fieldInView, showView } = useScrollIntoView(lifted > 0);
  const isReduced = useReduceMotion();
  const [spots] = useState(() => new Map<keyof BusinessDraft, View>());
  const spot = (field: keyof BusinessDraft) => (node: View | null) => {
    if (node) spots.set(field, node);
  };
  // Kept, because the page may make a new `initial` each time it draws.
  const [first] = useState(initial);
  const [draft, setDraft] = useState(first);
  const [isDone, setDone] = useState(false);
  // Signed out and on the way to sign-in: leaving asks nothing.
  const isGuarded = useSession().user !== null && !isDone;
  const [problem, setProblem] = useState<BusinessProblem | null>(null);
  const [isPosting, setPosting] = useState(false);
  const set = (change: Partial<BusinessDraft>) => {
    setDraft((current) => ({ ...current, ...change }));
    // The field being fixed stops being flagged; a new problem waits for Send.
    setProblem((found) => (found?.field && found.field in change ? null : found));
  };
  const errorFor = (field: keyof BusinessDraft) =>
    problem?.field === field ? problem.message : undefined;
  useUnsavedChangesGuard({
    isDirty: isGuarded && hasBusinessChanges(draft, blank ?? first),
    isSaving: isGuarded && isPosting,
    onDiscard,
  });
  useEffect(() => {
    if (draft !== first) onChange?.(draft);
  }, [draft, first, onChange]);
  // Not from `submit`: the form must first draw without its question, or it would hold this Back.
  useEffect(() => {
    if (isDone) onDone?.();
    // Once, as the send is taken.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDone]);

  const showWrong = useEffectEvent((field: keyof BusinessDraft) => {
    const wrong = spots.get(field);
    if (!wrong) return;
    // The page runs under the status bar, so the field has to land below it.
    const belowStatusBar: Parameters<typeof showView>[0] = {
      measureInWindow: (done) =>
        wrong.measureInWindow((x, y, width, height) =>
          done(x, y - insets.top, width, height + insets.top),
        ),
    };
    showView(belowStatusBar, !isReduced);
  });
  // A frame later, when the message is laid out under its field.
  useEffect(() => {
    const field = problem?.field;
    if (!field) return undefined;
    const frame = requestAnimationFrame(() => showWrong(field));
    return () => cancelAnimationFrame(frame);
  }, [problem]);

  const submit = async () => {
    setPosting(true);
    setProblem(null);
    const found = await onSubmit(draft);
    setPosting(false);
    if (found === null) return setDone(true);
    // Shown under its field and above the button, and spoken: a screen reader does not read text that merely appears.
    setProblem(found);
    AccessibilityInfo.announceForAccessibility(found.message);
  };

  const sides = { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right };

  return (
    <View style={[styles.screen, { backgroundColor: c.surface, paddingBottom: lifted }]}>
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
          leading="close"
          onLeading={() => (router.canGoBack() ? router.back() : router.replace('/sell'))}
          title={isEdit ? 'Edit your business' : 'List your business'}
          subtitle={isEdit ? 'Change any detail, then save.' : 'Free. It shows in Services.'}
        />
        <View style={[styles.main, sides]}>
          <View ref={spot('businessName')} collapsable={false}>
            <Field
              error={errorFor('businessName')}
              label="Business name"
              onFocus={fieldInView.onLayout}
              value={draft.businessName}
              onChangeText={(businessName) => set({ businessName })}
              hint="At least 3 letters. People see this name."
              editable={!isPosting}
            />
          </View>

          <View ref={spot('category')} collapsable={false} style={styles.group}>
            <SectionTitle title="Your trade" variant="heading" />
            {isEdit ? (
              <FixedTrade trade={draft.category} />
            ) : (
              <TradeChoice
                value={draft.category}
                onChange={(category) =>
                  set({ category, alsoCategories: keptFor(category, draft.alsoCategories) })
                }
                isDisabled={isPosting}
              />
            )}
            <FieldError message={errorFor('category')} />
            <OtherServices
              main={draft.category}
              value={draft.alsoCategories ?? []}
              onChange={(alsoCategories) => set({ alsoCategories })}
              isDisabled={isPosting}
            />
          </View>

          <Field
            label="About the business, if you like"
            onFocus={fieldInView.onLayout}
            value={draft.about}
            onChangeText={(about) => set({ about })}
            multiline
            multilineHeight={100}
            editable={!isPosting}
          />

          <Where
            draft={draft}
            set={set}
            errorFor={errorFor}
            isDisabled={isPosting}
            onFocus={fieldInView.onLayout}
            spot={spot}
          />

          <View style={[styles.experience, { backgroundColor: c.tint }]}>
            <SectionTitle
              title="Your experience"
              variant="heading"
              detail="Leave it empty if you are just starting."
            />
            <View
              style={[
                styles.pair,
                (errorFor('experienceYears') || errorFor('projectsCompleted')) !== undefined &&
                  styles.fromTop,
              ]}
            >
              <View ref={spot('experienceYears')} collapsable={false} style={styles.years}>
                <CountField
                  error={errorFor('experienceYears')}
                  label="Years"
                  onFocus={fieldInView.onLayout}
                  value={draft.experienceYears}
                  onChangeText={(experienceYears) => set({ experienceYears })}
                  maxLength={2}
                  isDisabled={isPosting}
                />
              </View>
              <View ref={spot('projectsCompleted')} collapsable={false} style={styles.projects}>
                <CountField
                  error={errorFor('projectsCompleted')}
                  label="Jobs finished"
                  onFocus={fieldInView.onLayout}
                  value={draft.projectsCompleted}
                  onChangeText={(projectsCompleted) => set({ projectsCompleted })}
                  maxLength={6}
                  isDisabled={isPosting}
                />
              </View>
            </View>
          </View>
          {/* The rating, the badge and the listing code are the server's: filling this in earns none of them. */}
          <RowsCard>
            {isEdit ? null : (
              <IconRow
                icon="eye"
                title="Shows straight away"
                subtitle="Our team may ask you to fix something later."
              />
            )}
            <IconRow
              icon="info"
              title="Listed does not mean checked"
              subtitle="Our team checks papers separately."
            />
          </RowsCard>
        </View>
      </ScrollView>
      <StatusBarCover />
      <StickyAction isLifted={lifted > 0}>
        <View style={styles.footer}>
          {problem ? (
            <Text style={[textStyles.body, { color: c.danger }]} accessibilityRole="alert">
              {problem.message}
            </Text>
          ) : null}
          <Button
            label={isEdit ? 'Save changes' : 'List my business'}
            onPress={() => void submit()}
            isLoading={isPosting}
          />
        </View>
      </StickyAction>
    </View>
  );
}

interface WhereProps {
  draft: BusinessDraft;
  set: (change: Partial<BusinessDraft>) => void;
  errorFor: (field: keyof BusinessDraft) => string | undefined;
  isDisabled: boolean;
  onFocus: () => void;
  /** Marks where a field is, to bring it into sight when it is wrong. */
  spot: (field: keyof BusinessDraft) => (node: View | null) => void;
}

function Where({ draft, set, errorFor, isDisabled, onFocus, spot }: WhereProps) {
  const c = useColors();
  return (
    <View style={styles.group}>
      <SectionTitle title="Where you work from" variant="heading" />
      <View ref={spot('locality')} collapsable={false}>
        <Field
          error={errorFor('locality')}
          label="Area"
          onFocus={onFocus}
          value={draft.locality}
          onChangeText={(locality) => set({ locality })}
          editable={!isDisabled}
        />
      </View>
      <View
        style={[
          styles.pair,
          (errorFor('city') || errorFor('pincode')) !== undefined && styles.fromTop,
        ]}
      >
        <View ref={spot('city')} collapsable={false} style={styles.half}>
          <Field
            error={errorFor('city')}
            label="City"
            onFocus={onFocus}
            value={draft.city}
            onChangeText={(city) => set({ city })}
            editable={!isDisabled}
          />
        </View>
        <View ref={spot('pincode')} collapsable={false} style={styles.half}>
          {/* Not optional: it is what places a business in an area. */}
          <Field
            error={errorFor('pincode')}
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
      <Text style={[textStyles.note, { color: c.muted }]}>
        People find you by this pincode. We do not show your street.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  page: { paddingBottom: 24 },
  main: { paddingTop: 20, gap: 20 },
  group: { gap: 12 },
  experience: {
    gap: 14,
    padding: 14,
    borderRadius: radius.card,
    borderCurve: 'continuous',
  },
  // By the bottom, so the boxes stay level when one label takes two lines.
  pair: { flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  // A message under one box must not push the other down.
  fromTop: { alignItems: 'flex-start' },
  half: { flex: 1 },
  years: { flex: 1 },
  projects: { flex: 1 },
  footer: { gap: 10 },
});
