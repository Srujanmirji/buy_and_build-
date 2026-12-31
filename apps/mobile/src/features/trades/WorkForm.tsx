import { useEffect, useState } from 'react';
import { router } from 'expo-router';
import { AccessibilityInfo, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { OwnProvider } from '@buybuild/contracts/types';
import { useUnsavedChangesGuard } from '@/features/account/unsavedChanges';
import type { PickedDocument } from '@/features/estate/post/documents';
import { Field, FieldError } from '@/features/estate/post/fields';
import { Button } from '@/features/ui/Button';
import { Chip } from '@/features/ui/Chip';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { Photo } from '@/features/ui/Photo';
import { PhotoSourceSheet } from '@/features/ui/PhotoSourceSheet';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { SectionTitle } from '@/features/ui/SectionTitle';
import { StatusBarCover } from '@/features/ui/StatusBarCover';
import { StickyAction } from '@/features/ui/StickyAction';
import { UploadProgress } from '@/features/ui/UploadProgress';
import { useFieldInView } from '@/features/ui/useFieldInView';
import { pageEdge, radius, scale, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { useKeyboardCover } from '@/lib/useKeyboardInset';
import { photoFailedWords, type PhotoFrom } from '@/lib/photoFrom';
import { uploadMessageColor } from '@/lib/upload';
import { useUpload } from '@/lib/useUpload';
import { addWork, uploadWorkPhoto } from './owner.client';
import { pickPhoto } from './pickPhoto';
import { useReloadWork } from './useOwnerPages';
import {
  buildWork,
  hasWorkChanges,
  photoProblem,
  sendWork,
  workKinds,
  type WorkDraft,
  type WorkField,
} from './jobForm';

/** One finished job: a photo and a few words about it. */
export function WorkForm({ business }: { business: OwnProvider }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  // Android's footer rides its own keyboard; iPhone's needs the whole page lifted.
  const cover = useKeyboardCover();
  const lifted = process.env.EXPO_OS === 'ios' ? cover : 0;
  const fieldInView = useFieldInView(lifted > 0);
  const reload = useReloadWork();
  const kinds = workKinds(business);
  const [first] = useState<WorkDraft>(() => ({
    title: '',
    category: kinds.length === 1 ? (kinds[0] ?? '') : '',
    city: business.city,
    year: String(new Date().getFullYear()),
    description: '',
  }));
  const [draft, setDraft] = useState(first);
  const [isDone, setDone] = useState(false);
  const [photo, setPhoto] = useState<PickedDocument | null>(null);
  const [problem, setProblem] = useState<{ message: string; field?: WorkField } | null>(null);
  const [isChoosing, setChoosing] = useState(false);
  const [isSending, setSending] = useState(false);
  const upload = useUpload();
  // Set once the job is on the server and only its photo is left to send.
  const [createdId, setCreatedId] = useState<string | null>(null);
  const set = (change: Partial<WorkDraft>) => {
    setDraft((current) => ({ ...current, ...change }));
    // The field being fixed stops being flagged; a new problem waits for Send.
    setProblem((found) => (found?.field && found.field in change ? null : found));
  };
  const errorFor = (field: WorkField) => (problem?.field === field ? problem.message : undefined);
  const isLocked = isSending || createdId !== null;
  const sides = { paddingLeft: pageEdge + insets.left, paddingRight: pageEdge + insets.right };
  const close = () =>
    router.canGoBack() ? router.back() : router.replace(`/sell/work/${business.listingCode}`);
  useUnsavedChangesGuard({
    isDirty: !isDone && hasWorkChanges(draft, first, photo !== null),
    isSaving: !isDone && isSending,
  });
  // Not from `submit`: the form must first draw without its question, or it would hold this Back.
  useEffect(() => {
    if (isDone) close();
    // Once, as the job is taken.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDone]);

  const fail = (message: string, field?: WorkField) => {
    setProblem({ message, field });
    AccessibilityInfo.announceForAccessibility(message);
  };

  const choose = async (from: PhotoFrom) => {
    setProblem(null);
    try {
      const picked = await pickPhoto(from);
      if (!picked) return;
      const unusable = photoProblem(picked);
      if (unusable) return fail(unusable, 'photo');
      setPhoto(picked);
      AccessibilityInfo.announceForAccessibility('Photo chosen.');
    } catch (cause) {
      fail(photoFailedWords(from, cause), 'photo');
    }
  };

  const submit = async () => {
    const built = buildWork(draft, photo !== null);
    if (!built.ok) return fail(built.error, built.field);
    setSending(true);
    setProblem(null);
    const sent = await sendWork({
      createdId,
      request: built.request,
      photo,
      add: (request) => addWork(business.id, request),
      upload: (id, picked) => uploadWorkPhoto(id, picked, upload.start()),
    });
    // Not awaited: the job is added whether or not the list reloads.
    void reload();
    setSending(false);
    if (sent.ok) {
      AccessibilityInfo.announceForAccessibility('Job added.');
      setDone(true);
      return;
    }
    setCreatedId(sent.createdId);
    fail(sent.createdId ? `The job was added, but not its photo. ${sent.message}` : sent.message);
  };

  return (
    <View style={[styles.screen, { backgroundColor: c.surface, paddingBottom: lifted }]}>
      <ScrollView
        {...fieldInView}
        contentInsetAdjustmentBehavior="automatic"
        style={styles.screen}
        contentContainerStyle={styles.page}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
      >
        <ScreenHeader leading="close" onLeading={close} title="Add a finished job" />
        <View style={sides}>
          <OverlapCard>
            <View style={styles.photoRow}>
              <View
                style={[styles.preview, { backgroundColor: c.raised }]}
                accessible={photo !== null}
                accessibilityLabel={photo ? 'The photo you chose' : undefined}
              >
                <Photo source={photo?.uri ?? null} emptyColor={c.tint} />
              </View>
              <View style={styles.photoWords}>
                <Text style={[textStyles.titleSmall, { color: c.ink }]} accessibilityRole="header">
                  One photo
                </Text>
                <Text style={[textStyles.bodySmall, { color: c.muted }]}>
                  JPEG, PNG or WebP, up to 8 MB.
                </Text>
                <View style={styles.choose}>
                  <Button
                    label={photo ? 'Change photo' : 'Choose photo'}
                    variant="soft"
                    icon="image"
                    disabled={isSending}
                    onPress={() => setChoosing(true)}
                  />
                </View>
              </View>
            </View>
          </OverlapCard>
          <FieldError message={errorFor('photo')} />
        </View>
        <View style={[styles.fields, sides]}>
          <Field
            error={errorFor('title')}
            label="Name of the job"
            onFocus={fieldInView.onLayout}
            value={draft.title}
            onChangeText={(title) => set({ title })}
            maxLength={160}
            editable={!isLocked}
          />
          <View style={styles.group}>
            <SectionTitle title="Kind of work" variant="heading" />
            <View style={styles.chips} accessibilityRole="radiogroup">
              {kinds.map((kind) => (
                <Chip
                  key={kind}
                  label={kind}
                  role="radio"
                  isSelected={draft.category === kind}
                  onPress={() => {
                    if (!isLocked) set({ category: kind });
                  }}
                />
              ))}
            </View>
            <FieldError message={errorFor('category')} />
          </View>
          <View
            style={[
              styles.pair,
              (errorFor('city') || errorFor('year')) !== undefined && styles.fromTop,
            ]}
          >
            <View style={styles.city}>
              <Field
                error={errorFor('city')}
                label="City"
                onFocus={fieldInView.onLayout}
                value={draft.city}
                onChangeText={(city) => set({ city })}
                maxLength={100}
                editable={!isLocked}
              />
            </View>
            <View style={styles.year}>
              <Field
                error={errorFor('year')}
                label="Year"
                onFocus={fieldInView.onLayout}
                value={draft.year}
                onChangeText={(year) => set({ year: year.replace(/\D/g, '') })}
                keyboardType="number-pad"
                maxLength={4}
                editable={!isLocked}
              />
            </View>
          </View>
          <Field
            error={errorFor('description')}
            label="About the job"
            onFocus={fieldInView.onLayout}
            value={draft.description}
            onChangeText={(description) => set({ description })}
            multiline
            multilineHeight={100}
            maxLength={4000}
            editable={!isLocked}
            hint="At least 10 characters. Phone numbers are taken out."
          />
        </View>
      </ScrollView>
      <StatusBarCover />
      <PhotoSourceSheet
        isVisible={isChoosing}
        title="Add a photo"
        note="JPEG, PNG or WebP, up to 8 MB."
        onPick={choose}
        onClose={() => setChoosing(false)}
      />
      <StickyAction isLifted={lifted > 0}>
        <View style={styles.footer}>
          {problem ? (
            <Text
              style={[textStyles.note, { color: c[uploadMessageColor(problem.message)] }]}
              accessibilityRole="alert"
            >
              {problem.message}
            </Text>
          ) : null}
          {isSending && upload.percent !== null ? (
            <UploadProgress percent={upload.percent} onCancel={upload.cancel} />
          ) : null}
          <Button
            label={createdId ? 'Send the photo again' : 'Add this job'}
            isLoading={isSending}
            onPress={() => void submit()}
          />
        </View>
      </StickyAction>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  page: { paddingBottom: 24 },
  photoRow: { flexDirection: 'row', gap: 14 },
  preview: {
    width: 120 * scale,
    minHeight: 140 * scale,
    borderRadius: radius.control,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  photoWords: { flex: 1, gap: 8 },
  choose: { marginTop: 'auto' },
  fields: { paddingTop: 20, gap: 20 },
  group: { gap: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pair: { flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  // A message under one box must not push the other down.
  fromTop: { alignItems: 'flex-start' },
  city: { flex: 1.5 },
  year: { flex: 1 },
  footer: { gap: 10 },
});
