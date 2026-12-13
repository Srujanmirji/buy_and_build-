import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Button } from '@/features/ui/Button';
import { TextField } from '@/features/ui/TextField';
import { useColors } from '@/lib/useColors';
import { minTouch, radius, textStyles } from '@/lib/theme';
import { pincodePatch } from '../draftFlow';
import { FieldError, type FieldsProps } from '../fields';

/** Suggested localities shown at once; the field still takes any name. */
const LOCALITY_SUGGESTIONS = 8;

export interface LocationProps extends FieldsProps {
  isLooking: boolean;
  localities: readonly string[];
  failure: string;
  onRetry?: () => void;
}

/** The pincode and locality (mobile posting M1); the wizard looks the pincode up. */
export function LocationFields({ draft, errors, update, isLooking, localities, failure, onRetry }: LocationProps) {
  const c = useColors();
  const typed = draft.locality.trim().toLowerCase();
  const suggestions = localities.filter((name) => name.toLowerCase() !== typed && name.toLowerCase().includes(typed)).slice(0, LOCALITY_SUGGESTIONS);
  const pincodeHint =
    isLooking ? 'Finding your area…' : draft.city ? `${draft.city}, ${draft.state}` : 'We fill in the city and state from it.';

  return (
    <>
      <View style={styles.field}>
        <TextField
          label="Pincode"
          value={draft.pincode}
          onChangeText={(text) => update(pincodePatch(text))}
          placeholder="580020"
          keyboardType="number-pad"
          maxLength={6}
          textContentType="postalCode"
          autoComplete="postal-code"
          hint={pincodeHint}
          accessibilityLiveRegion="polite"
        />
        <FieldError message={failure || errors.pincode} isLive={failure !== ''} />
        {onRetry ? <Button label="Check again" variant="secondary" onPress={onRetry} /> : null}
      </View>
      <View style={styles.field}>
        <TextField
          label="Locality"
          value={draft.locality}
          onChangeText={(locality) => update({ locality })}
          placeholder="e.g. Vidyanagar"
          maxLength={160}
          hint="Shown on the listing. Your exact address is never shown."
        />
        <FieldError message={errors.locality} />
        {suggestions.length > 0 ? (
          <View style={styles.wrap} accessibilityLabel={`Areas in ${draft.pincode}`}>
            {suggestions.map((name) => (
              <Pressable
                key={name}
                onPress={() => update({ locality: name })}
                accessibilityRole="button"
                accessibilityLabel={`Use ${name}`}
                style={({ pressed }) => [styles.option, { borderColor: c.border, backgroundColor: c.surface }, pressed && styles.pressed]}
              >
                <Text style={[textStyles.subheadline, { color: c.ink }]}>{name}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  field: { gap: 6 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  option: {
    minHeight: minTouch,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.control,
    borderCurve: 'continuous',
    borderWidth: 1,
    justifyContent: 'center',
  },
  pressed: { opacity: 0.75 },
});
