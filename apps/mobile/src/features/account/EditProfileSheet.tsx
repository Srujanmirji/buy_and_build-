import { StyleSheet, Text, View } from 'react-native';
import type { UserProfile } from '@buybuild/contracts/types';
import { formatPhone } from '@/features/reveals/contactState';
import { Button } from '@/features/ui/Button';
import { Sheet } from '@/features/ui/Sheet';
import { TextField, type TextFieldProps } from '@/features/ui/TextField';
import { textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import type { ProfileField } from './profileForm';
import { leaveForm } from './unsavedChanges';
import { useProfileEditor } from './useProfileEditor';

/** Edit profile. Mounted only while open, so it starts from the saved values. */
export function EditProfileSheet({ profile, onClose }: { profile: UserProfile; onClose: () => void }) {
  const c = useColors();
  const editor = useProfileEditor(profile);
  const { draft, errors, problem } = editor;
  const set = (field: ProfileField) => (text: string) => editor.set(field, text);

  return (
    <Sheet
      isVisible
      title="Edit profile"
      // Asks before dropping changes, and waits for a save: only this sheet shows its error.
      onClose={() => leaveForm(editor, onClose)}
      // The answer sits by the button, or the keyboard and a long form would hide it.
      footer={
        <View style={styles.field}>
          {editor.isSaved ? (
            <Text style={[textStyles.body, { color: c.ink }]} accessibilityLiveRegion="polite">
              Saved.
            </Text>
          ) : null}
          {problem ? (
            <Text style={[textStyles.body, { color: c.danger }]} accessibilityRole="alert" accessibilityLiveRegion="polite">
              {problem}
            </Text>
          ) : null}
          <Button label="Save changes" onPress={editor.save} disabled={!editor.isDirty} isLoading={editor.isSaving} />
        </View>
      }
    >
      <View>
        <Text style={[textStyles.label, { color: c.ink }]}>Phone</Text>
        {/* The account is the phone number: changing it is a new sign-in, not a text field. */}
        <Text style={[textStyles.body, { color: c.muted }]}>{formatPhone(profile.phone)}</Text>
      </View>

      <Field label="Name" value={draft.fullName} onChangeText={set('fullName')} error={errors.fullName} autoComplete="name" />
      <Field
        label="Email (optional)"
        value={draft.email}
        onChangeText={set('email')}
        error={errors.email}
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
      />
      <Field label="City (optional)" value={draft.city} onChangeText={set('city')} error={errors.city} />
      <Field
        label="Pincode (optional)"
        hint="Which sellers serve you depends on this."
        value={draft.pincode}
        onChangeText={set('pincode')}
        error={errors.pincode}
        keyboardType="number-pad"
      />
      <Field
        label="GSTIN (optional)"
        hint="For GST invoices on business purchases."
        value={draft.gstin}
        onChangeText={set('gstin')}
        error={errors.gstin}
        autoCapitalize="characters"
      />
    </Sheet>
  );
}

function Field({ error, hint, ...field }: TextFieldProps & { error: string | undefined }) {
  const c = useColors();
  return (
    <View style={styles.field}>
      <TextField {...field} autoCorrect={false} hint={error === undefined ? hint : undefined} hasError={error !== undefined} />
      {error !== undefined ? (
        <Text style={[textStyles.caption, { color: c.danger }]} accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({ field: { gap: 8 } });
