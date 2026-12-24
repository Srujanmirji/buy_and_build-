import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { UserProfile } from '@buybuild/contracts/types';
import { formatPhone } from '@/features/reveals/contactState';
import { Button } from '@/features/ui/Button';
import { Sheet } from '@/features/ui/Sheet';
import { TextField, type TextFieldProps } from '@/features/ui/TextField';
import { textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { draftFrom, profilePatch, validateProfile, type ProfileDraft } from './profileForm';
import { useUpdateProfile } from './useProfile';

/**
 * Edit profile. Mounted only while open, so it starts from the saved values
 * once and a background refetch never overwrites what is being typed.
 */
export function EditProfileSheet({ profile, onClose }: { profile: UserProfile; onClose: () => void }) {
  const c = useColors();
  const original = draftFrom(profile);
  const [draft, setDraft] = useState<ProfileDraft>(original);
  const [showErrors, setShowErrors] = useState(false);
  const save = useUpdateProfile();

  const errors = validateProfile(draft, original);
  const patch = profilePatch(draft, original);
  const hasChanges = Object.keys(patch).length > 0 || Object.keys(errors).length > 0;
  const shown = showErrors ? errors : {};
  const problem = save.error?.message ?? (Object.keys(shown).length > 0 ? 'Check the details marked above.' : '');
  const set = (field: keyof ProfileDraft) => (text: string) => {
    // Resetting a running save would drop its answer.
    if (!save.isPending) save.reset();
    setDraft((current) => ({ ...current, [field]: text }));
  };

  const submit = () => {
    setShowErrors(true);
    if (Object.keys(errors).length > 0 || Object.keys(patch).length === 0) return;
    save.mutate(patch);
  };

  return (
    <Sheet
      isVisible
      title="Edit profile"
      // Only this sheet shows the save's error, so it stays until the answer is in.
      onClose={save.isPending ? () => {} : onClose}
      // The answer sits by the button, or the keyboard and a long form would hide it.
      footer={
        <View style={styles.field}>
          {save.isSuccess ? (
            <Text style={[textStyles.body, { color: c.ink }]} accessibilityLiveRegion="polite">
              Saved.
            </Text>
          ) : null}
          {problem ? (
            <Text style={[textStyles.body, { color: c.danger }]} accessibilityRole="alert" accessibilityLiveRegion="polite">
              {problem}
            </Text>
          ) : null}
          <Button label="Save changes" onPress={submit} disabled={!hasChanges} isLoading={save.isPending} />
        </View>
      }
    >
      <View>
        <Text style={[textStyles.label, { color: c.ink }]}>Phone</Text>
        {/* The account is the phone number: changing it is a new sign-in, not a text field. */}
        <Text style={[textStyles.body, { color: c.muted }]}>{formatPhone(profile.phone)}</Text>
      </View>

      <Field label="Name" value={draft.fullName} onChangeText={set('fullName')} error={shown.fullName} autoComplete="name" />
      <Field
        label="Email (optional)"
        value={draft.email}
        onChangeText={set('email')}
        error={shown.email}
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
      />
      <Field label="City (optional)" value={draft.city} onChangeText={set('city')} error={shown.city} />
      <Field
        label="Pincode (optional)"
        hint="Which sellers serve you depends on this."
        value={draft.pincode}
        onChangeText={(text) => set('pincode')(text.replace(/\D/g, '').slice(0, 6))}
        error={shown.pincode}
        keyboardType="number-pad"
      />
      <Field
        label="GSTIN (optional)"
        hint="For GST invoices on business purchases."
        value={draft.gstin}
        onChangeText={(text) => set('gstin')(text.toUpperCase().slice(0, 15))}
        error={shown.gstin}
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
