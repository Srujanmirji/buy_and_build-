import { StyleSheet, Text, View } from 'react-native';
import { Button } from '@/features/ui/Button';
import { Chip } from '@/features/ui/Chip';
import { NumberField } from '@/features/ui/NumberField';
import { useColors } from '@/lib/useColors';
import { textStyles } from '@/lib/theme';
import { pincodePatch } from '../draftFlow';
import { Field, FieldError, Space, type FieldsProps } from '../fields';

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
  // Nothing more to suggest once one of the area's own names is in the field.
  const isKnown = localities.some((name) => name.toLowerCase() === typed);
  const suggestions = isKnown ? [] : localities.filter((name) => name.toLowerCase().includes(typed)).slice(0, LOCALITY_SUGGESTIONS);
  const found = isLooking ? 'Finding your area…' : draft.city ? `${draft.city}, ${draft.state}` : 'We fill in the city and state from it.';
  const place = [draft.locality.trim(), draft.city].filter(Boolean).join(', ');
  const pincodeError = failure || errors.pincode;

  return (
    <>
      <Space size={32} />
      <View style={styles.pincode}>
        <NumberField
          label="Pincode"
          kind="code"
          value={draft.pincode}
          onChangeText={(text) => update(pincodePatch(text))}
          placeholder="580020"
          maxLength={6}
          textContentType="postalCode"
          autoComplete="postal-code"
          hasError={Boolean(pincodeError)}
        />
        {/* Always mounted, so a screen reader hears the city when it arrives. */}
        <Text style={[textStyles.body, { color: c.inkSoft }]} accessibilityLiveRegion="polite">
          {found}
        </Text>
        <FieldError message={pincodeError} isLive={failure !== ''} />
        {onRetry ? <Button label="Check again" variant="secondary" onPress={onRetry} /> : null}
      </View>
      <Space size={28} />
      <Field label="Locality" value={draft.locality} onChangeText={(locality) => update({ locality })} placeholder="e.g. Vidyanagar" maxLength={160} error={errors.locality} />
      {suggestions.length > 0 ? (
        <View style={styles.suggestions} accessibilityLabel={`Areas in ${draft.pincode}`}>
          {suggestions.map((name) => (
            <Chip key={name} label={name} isSelected={false} onPress={() => update({ locality: name })} />
          ))}
        </View>
      ) : null}
      <Space size={48} />
      {place ? (
        <>
          <Text style={[textStyles.body, { color: c.muted }]}>Buyers will see</Text>
          <Text style={[textStyles.title, styles.place, { color: c.ink }]}>{place}</Text>
        </>
      ) : null}
      <Text style={[textStyles.body, styles.privacy, { color: c.muted }]}>Your exact address is never shown.</Text>
    </>
  );
}

const styles = StyleSheet.create({
  pincode: { gap: 12 },
  suggestions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  place: { marginTop: 4 },
  privacy: { marginTop: 6 },
});
