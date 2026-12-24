import { StyleSheet, Text, View } from 'react-native';
import { Button } from '@/features/ui/Button';
import { Chip } from '@/features/ui/Chip';
import { NumberField } from '@/features/ui/NumberField';
import { OverlapCard } from '@/features/ui/OverlapCard';
import { useColors } from '@/lib/useColors';
import { radius, textStyles } from '@/lib/theme';
import { pincodePatch } from '../draftFlow';
import { Field, FieldError, type FieldsProps } from '../fields';
import { Picture } from '../Picture';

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

/** The pincode and locality (mobile posting M1); the wizard looks the pincode up. */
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
      <BuyersSee place={[draft.locality.trim(), draft.city].filter(Boolean).join(', ')} />
    </>
  );
}

/** What the listing will say about where it is, over a picture of a home. */
function BuyersSee({ place }: { place: string }) {
  const c = useColors();
  return (
    <View style={[styles.panel, { backgroundColor: c.propertiesPale }]}>
      <View style={styles.words}>
        {place ? (
          <>
            <Text style={[textStyles.bodySmall, { color: c.ink }]}>Buyers will see</Text>
            <Text style={[textStyles.titleSmall, { color: c.ink }]}>{place}</Text>
          </>
        ) : null}
        <Text style={[textStyles.bodySmall, { color: c.ink }]}>Your exact address is never shown.</Text>
      </View>
      <Picture name="villaCut" width="100%" style={styles.home} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: 20 },
  pincode: { gap: 8 },
  suggestions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  panel: { marginTop: 32, minHeight: 304, justifyContent: 'space-between', gap: 8, overflow: 'hidden', borderRadius: radius.card, borderCurve: 'continuous' },
  words: { padding: 18, paddingBottom: 0, gap: 4 },
  // Runs a little past the panel's corner, as drawn.
  home: { width: '100%', marginLeft: 4, marginBottom: -4 },
});
