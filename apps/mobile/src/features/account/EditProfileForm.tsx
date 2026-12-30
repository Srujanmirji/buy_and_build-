import { useRef, type ReactNode } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type TextInput,
} from 'react-native';
import type { UserProfile } from '@buybuild/contracts/types';
import { formatPhone } from '@/features/reveals/contactState';
import { Button } from '@/features/ui/Button';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { ScreenHeader } from '@/features/ui/ScreenHeader';
import { SectionTitle } from '@/features/ui/SectionTitle';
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
import { IconRow } from './IconRow';
import { Initial } from './Initial';
import { isCramped } from './layoutRules';
import { saveWhy, type ProfileField } from './profileForm';
import { RowCard } from './RowCard';
import { useUnsavedChangesGuard } from './unsavedChanges';
import { useProfileEditor } from './useProfileEditor';

const SAVED = 'Saved.';
/** For the button: "Fix the email first". */
const FIELD_NAMES: Record<ProfileField, string> = {
  fullName: 'name',
  email: 'email',
  city: 'city',
  pincode: 'pincode',
  gstin: 'GSTIN',
};
const SIGNED_OUT = 'You’re signed out. Sign in again to save.';

export interface EditProfileFormProps {
  /** The saved values the form starts from. */
  profile: UserProfile;
  onDone: () => void;
  onSignIn: () => void;
  onChangeNumber: () => void;
}

/** Edit profile, a full page. It stays mounted if the session ends, so nothing typed is lost. */
export function EditProfileForm({
  profile,
  onDone,
  onSignIn,
  onChangeNumber,
}: EditProfileFormProps) {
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
  const { draft, errors, problem, toFix, invalid, unsaved: changes } = editor;
  const nameInput = useRef<TextInput>(null);
  const emailInput = useRef<TextInput>(null);
  const cityInput = useRef<TextInput>(null);
  const pincodeInput = useRef<TextInput>(null);
  const gstinInput = useRef<TextInput>(null);
  useAnnounce(
    editor.isSignedOut
      ? SIGNED_OUT
      : problem || (toFix && errors[toFix]) || (editor.isSaved ? SAVED : ''),
  );
  const bind = (field: ProfileField) => ({
    value: draft[field],
    onChangeText: (text: string) => editor.set(field, text),
    onFocus: showField,
    onBlur: () => editor.leave(field),
    error: errors[field],
  });
  const save = () => {
    editor.save();
    if (!invalid) return;
    const input = {
      fullName: nameInput,
      email: emailInput,
      city: cityInput,
      pincode: pincodeInput,
      gstin: gstinInput,
    }[invalid];
    input.current?.focus();
  };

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
        <ScreenHeader leading="back" title="Edit profile" onLeading={onDone} />
        <View style={styles.sides}>
          {/* The account is the phone number: changing it takes a code, not a text field. */}
          <OverlapCard>
            <View style={[styles.number, isStacked && styles.wraps]}>
              <Initial name={draft.fullName} fill={c.tint} />
              {/* With large text the number takes a line of its own rather than running into Change. */}
              <View accessible style={isStacked ? styles.grows : styles.fill}>
                <Text style={[textStyles.note, { color: c.muted }]}>Your number</Text>
                <Text style={[textStyles.button, { color: c.ink }]}>
                  {formatPhone(user?.phone ?? profile.phone)}
                </Text>
              </View>
              {user ? (
                <TextLink
                  label="Change"
                  accessibilityLabel="Change number"
                  onPress={onChangeNumber}
                  isAtEnd
                />
              ) : null}
            </View>
          </OverlapCard>

          <Group title="About you">
            <Field label="Name" ref={nameInput} {...bind('fullName')} autoComplete="name" />
            <Field
              label="Email, if you like"
              ref={emailInput}
              {...bind('email')}
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
            />
          </Group>

          <Group title="Where you are">
            <View style={isStacked ? styles.cityStack : styles.cityRow}>
              <View style={!isStacked && styles.city}>
                <Field label="City" ref={cityInput} {...bind('city')} />
              </View>
              <View style={!isStacked && styles.pincode}>
                <Field
                  label="Pincode"
                  ref={pincodeInput}
                  {...bind('pincode')}
                  keyboardType="number-pad"
                />
              </View>
            </View>
            <Text style={[textStyles.note, styles.hint, { color: c.muted }]}>
              Which sellers serve you depends on your pincode.
            </Text>
          </Group>

          <Group title="For business">
            <Field
              label="GSTIN, if you have one"
              hint="15 letters and numbers. It goes on GST invoices for business purchases."
              ref={gstinInput}
              {...bind('gstin')}
              autoCapitalize="characters"
            />
          </Group>

          <View style={[styles.group, styles.who]}>
            <SectionTitle title="Who sees this" />
            <RowCard>
              <IconRow icon="eye" title="Owners you contact" detail="Your name and number" />
              <IconRow icon="shop" title="Shops you ask" detail="Your name and number" />
            </RowCard>
          </View>
        </View>
      </ScrollView>
      <StatusBarCover isShown={isScrolled} />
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
            <View style={isStacked ? styles.saveStack : styles.save}>
              {changes > 0 || (!editor.isDirty && !toFix && !editor.isSaved) ? (
                <Text
                  style={[textStyles.labelSmall, !isStacked && styles.unsaved, { color: c.ink }]}
                >
                  {saveWhy(changes)}
                </Text>
              ) : null}
              <View style={!isStacked && styles.fill}>
                <Button
                  label={toFix ? `Fix the ${FIELD_NAMES[toFix]} first` : 'Save'}
                  accessibilityLabel={toFix ? undefined : 'Save changes'}
                  onPress={save}
                  disabled={!editor.isDirty && !toFix}
                  isLoading={editor.isSaving}
                />
              </View>
            </View>
          )}
        </View>
      </StickyAction>
    </View>
  );
}

/** A titled white card of fields. */
function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.group}>
      <SectionTitle title={title} />
      <View>
        <OverlapCard>
          <View style={styles.pair}>{children}</View>
        </OverlapCard>
      </View>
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
  number: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  wraps: { flexWrap: 'wrap' },
  // No flexShrink: with both, iPhone starts this at no width, so the row never wraps.
  grows: { flexGrow: 1, maxWidth: '100%' },
  group: { marginTop: 20 },
  save: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  saveStack: { gap: 8 },
  unsaved: { flex: 0.8 },
  who: { gap: 10 },
  pair: { gap: 16 },
  cityRow: { flexDirection: 'row', gap: 10 },
  cityStack: { gap: 16 },
  city: { flex: 1.15, minWidth: 0 },
  pincode: { flex: 1, minWidth: 0 },
  hint: { marginTop: -8 },
  field: { gap: 8 },
  answer: { gap: 8 },
});
