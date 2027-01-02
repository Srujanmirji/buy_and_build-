import { StyleSheet, Text, View } from 'react-native';
import { TextField } from '@/features/ui/TextField';
import { textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { FieldError, Note, type FieldsProps } from './fields';
import type { ReferralCode } from './useReferralCode';

/** The API takes no longer one to check. */
const MAX_TYPED = 32;

/** An agent's or builder's referral code. The draft keeps the one it started with, so after that it is only shown. */
export function ReferralField({
  draft,
  errors,
  update,
  referral,
}: FieldsProps & { referral: ReferralCode }) {
  const c = useColors();
  if (draft.serverId) {
    const kept = draft.referralCode.trim().toUpperCase();
    return kept ? <Note>{`Referral code ${kept} is kept on this draft.`}</Note> : null;
  }
  return (
    <View style={styles.field}>
      <TextField
        label="Referral code (optional)"
        placeholder="e.g. RAJ8412"
        value={draft.referralCode}
        onChangeText={(referralCode) => update({ referralCode })}
        onBlur={() => void referral.isRefused()}
        autoCapitalize="characters"
        autoComplete="off"
        autoCorrect={false}
        maxLength={MAX_TYPED}
        hint="Got one from a Buy N Build agent? They are rewarded once this listing is approved. It costs you nothing."
        hasError={Boolean(errors.referralCode)}
      />
      {referral.status ? (
        <Text style={[textStyles.captionStrong, { color: c.ink }]} accessibilityLiveRegion="polite">
          {referral.status}
        </Text>
      ) : null}
      <FieldError message={errors.referralCode} isLive />
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: 6 },
});
