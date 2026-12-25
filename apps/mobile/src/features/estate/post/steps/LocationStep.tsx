import { StyleSheet, Text, View } from 'react-native';
import { Button } from '@/features/ui/Button';
import { Chip } from '@/features/ui/Chip';
import { NumberField } from '@/features/ui/NumberField';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { useColors } from '@/lib/useColors';
import { textStyles } from '@/lib/theme';
import { pincodePatch } from '../draftFlow';
import { Field, FieldError, type FieldsProps } from '../fields';
import { MoreLocation } from './MoreLocation';

/** Suggested localities shown at once; the field still takes any name. */
const LOCALITY_SUGGESTIONS = 8;
/** How far the card reaches up into the header; the wizard leaves it that much tint. */
export const LOCATION_LIFT = 64;

export interface LocationProps extends FieldsProps {
  isLooking: boolean;
  localities: readonly string[];
  failure: string;
  onRetry?: () => void;
}

/** The pincode and locality (mobile posting M1), then the optional rest; the wizard looks the pincode up. */
export function LocationFields({ draft, errors, update, isLooking, localities, failure, onRetry }: LocationProps) {
  const c = useColors();
  const typed = draft.locality.trim().toLowerCase();
  // Nothing more to suggest once one of the area's own names is in the field.
  const isKnown = localities.some((name) => name.toLowerCase() === typed);
  const suggestions = isKnown ? [] : localities.filter((name) => name.toLowerCase().includes(typed)).slice(0, LOCALITY_SUGGESTIONS);
  const found = isLooking ? 'Finding your area…' : draft.city ? `${draft.city}, ${draft.state}` : 'We fill in the city and state from it.';
  const pincodeError = failure || errors.pincode;

  return (
    <>
      <OverlapCard lift={LOCATION_LIFT}>
        <View style={styles.card}>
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
            <Text style={[textStyles.note, { color: c.muted }]} accessibilityLiveRegion="polite">
              {found}
            </Text>
            <FieldError message={pincodeError} isLive={failure !== ''} />
            {onRetry ? <Button label="Check again" variant="secondary" onPress={onRetry} /> : null}
          </View>
          <Field label="Locality" value={draft.locality} onChangeText={(locality) => update({ locality })} placeholder="e.g. Vidyanagar" maxLength={160} error={errors.locality} />
          {suggestions.length > 0 ? (
            <View style={styles.suggestions} accessibilityLabel={`Areas in ${draft.pincode}`}>
              {suggestions.map((name) => (
                <Chip key={name} label={name} isSelected={false} onPress={() => update({ locality: name })} />
              ))}
            </View>
          ) : null}
        </View>
      </OverlapCard>
      <MoreLocation draft={draft} errors={errors} update={update} />
    </>
  );
}

const styles = StyleSheet.create({
  card: { gap: 20 },
  pincode: { gap: 8 },
  suggestions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
