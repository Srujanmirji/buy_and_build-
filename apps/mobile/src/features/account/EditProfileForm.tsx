import { ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import type { UserProfile } from '@buybuild/contracts/types';
import { formatPhone } from '@/features/reveals/contactState';
import { Button } from '@/features/ui/Button';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { StatusBarCover, useScrolled } from '@/features/ui/StatusBarCover';
import { StickyAction } from '@/features/ui/StickyAction';
import { TextField, type TextFieldProps } from '@/features/ui/TextField';
import { TextLink } from '@/features/ui/TextLink';
import { useFieldInView } from '@/features/ui/useFieldInView';
import { useSession } from '@/lib/sessionContext';
import { pageEdge, textStyles } from '@/lib/theme';
import { useAnnounce } from '@/lib/useAnnounce';
import { useColors } from '@/lib/useColors';
import { useKeyboardCover } from '@/lib/useKeyboardInset';
import { isCramped } from './layoutRules';
import type { ProfileField } from './profileForm';
import { useUnsavedChangesGuard } from './unsavedChanges';
import { useProfileEditor } from './useProfileEditor';

/** How far the card with the name reaches up into the header. */
const LIFT = 84;
const SAVED = 'Saved.';
const SIGNED_OUT = 'You’re signed out. Sign in again to save.';

export interface EditProfileFormProps {
  /** The saved values the form starts from. */
  profile: UserProfile;
  onDone: () => void;
  onSignIn: () => void;
  onChangeNumber: () => void;
}

/** Edit profile, a full page. It stays mounted if the session ends, so nothing typed is lost. */
export function EditProfileForm({ profile, onDone, onSignIn, onChangeNumber }: EditProfileFormProps) {
  const c = useColors();
  // The form keeps the profile it started with; a changed number is on the session.
  const { user } = useSession();
  const editor = useProfileEditor(profile);
  useUnsavedChangesGuard(editor);
  const { isScrolled, scrolling } = useScrolled();
  // Android's footer rides its own keyboard; iPhone's needs the whole page lifted.
  const cover = useKeyboardCover();
  const lifted = process.env.EXPO_OS === 'ios' ? cover : 0;
  const fieldInView = useFieldInView(lifted > 0);
  const showField = fieldInView.onLayout;
  const { width, fontScale } = useWindowDimensions();
  // Stacked when one label would wrap before the other and the boxes stop lining up.
  const isStacked = isCramped(width, fontScale);
  const { draft, errors, problem } = editor;
  useAnnounce(editor.isSignedOut ? SIGNED_OUT : problem || (editor.isSaved ? SAVED : ''));
  const set = (field: ProfileField) => (text: string) => editor.set(field, text);

  return (
    <View style={[styles.fill, { backgroundColor: c.page, paddingBottom: lifted }]}>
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
        <ScreenHeader
          tone="properties"
          leading="back"
          right={<TextLink label="Done" variant="strong" onPress={onDone} isAtEnd />}
          title="Your details"
          overlap={LIFT}
        >
          {/* The account is the phone number: changing it takes a code, not a text field. */}
          <View accessible>
            <Text style={[textStyles.bodySmall, { color: c.ink }]}>Phone</Text>
            <Text style={[textStyles.title, { color: c.ink }]}>{formatPhone(user?.phone ?? profile.phone)}</Text>
          </View>
          {user ? <TextLink label="Change number" onPress={onChangeNumber} /> : null}
        </ScreenHeader>

        <View style={styles.sides}>
          <OverlapCard lift={LIFT}>
            <View style={styles.pair}>
              <Field
                label="Name"
                onFocus={showField}
                value={draft.fullName}
                onChangeText={set('fullName')}
                error={errors.fullName}
                autoComplete="name"
              />
              <Field
                label="Email (optional)"
                onFocus={showField}
                value={draft.email}
                onChangeText={set('email')}
                error={errors.email}
                keyboardType="email-address"
                autoCapitalize="none"
                autoComplete="email"
              />
            </View>
          </OverlapCard>

          <View style={styles.rest}>
            <View style={isStacked ? styles.cityStack : styles.cityRow}>
              <View style={!isStacked && styles.city}>
                <Field
                  label="City (optional)"
                  onFocus={showField}
                  value={draft.city}
                  onChangeText={set('city')}
                  error={errors.city}
                />
              </View>
              <View style={!isStacked && styles.pincode}>
                <Field
                  label="Pincode (optional)"
                  onFocus={showField}
                  value={draft.pincode}
                  onChangeText={set('pincode')}
                  error={errors.pincode}
                  keyboardType="number-pad"
                />
              </View>
            </View>
            <Text style={[textStyles.note, styles.hint, { color: c.muted }]}>
              Which sellers serve you depends on your pincode.
            </Text>
            <View style={styles.gstin}>
              <Field
                label="GSTIN (optional)"
                onFocus={showField}
                hint="For GST invoices on business purchases."
                value={draft.gstin}
                onChangeText={set('gstin')}
                error={errors.gstin}
                autoCapitalize="characters"
              />
            </View>
          </View>
        </View>
      </ScrollView>
      <StatusBarCover isShown={isScrolled} tone="properties" />
      {/* The answer sits by the button, or the keyboard and a long form would hide it. */}
      <StickyAction isLifted={lifted > 0}>
        <View style={styles.answer}>
          {editor.isSaved ? (
            <Text style={[textStyles.body, { color: c.ink }]} accessibilityLiveRegion="polite">
              {SAVED}
            </Text>
          ) : null}
          {problem ? (
            <Text
              style={[textStyles.body, { color: c.danger }]}
              accessibilityRole="alert"
              accessibilityLiveRegion="polite"
            >
              {problem}
            </Text>
          ) : null}
          {editor.isSignedOut ? (
            <>
              <Text style={[textStyles.body, { color: c.ink }]} accessibilityLiveRegion="polite">
                {SIGNED_OUT}
              </Text>
              <Button label="Sign in" onPress={onSignIn} />
            </>
          ) : (
            <Button
              label="Save changes"
              onPress={editor.save}
              disabled={!editor.isDirty}
              isLoading={editor.isSaving}
            />
          )}
        </View>
      </StickyAction>
    </View>
  );
}

function Field({ error, hint, ...field }: TextFieldProps & { error: string | undefined }) {
  const c = useColors();
  return (
    <View style={styles.field}>
      <TextField
        {...field}
        autoCorrect={false}
        hint={error === undefined ? hint : undefined}
        hasError={error !== undefined}
      />
      {error !== undefined ? (
        <Text style={[textStyles.caption, { color: c.danger }]} accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  page: { paddingBottom: 24 },
  sides: { paddingHorizontal: pageEdge },
  pair: { gap: 18 },
  rest: { paddingTop: 28 },
  cityRow: { flexDirection: 'row', gap: 12 },
  cityStack: { gap: 18 },
  city: { flex: 1.15 },
  pincode: { flex: 1 },
  hint: { marginTop: 8 },
  gstin: { marginTop: 24 },
  field: { gap: 8 },
  answer: { gap: 8 },
});
