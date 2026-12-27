import { StyleSheet, Text, View } from 'react-native';
import { Button } from '@/features/ui/Button';
import { Chip } from '@/features/ui/Chip';
import { Icon } from '@/features/ui/Icon';
import { useColors } from '@/lib/useColors';
import { textStyles } from '@/lib/theme';
import { pincodePatch } from '../draftFlow';
import { Field, FieldError, type FieldsProps } from '../fields';
import { Block } from '../parts';
import { MoreLocation } from './MoreLocation';
import type { PrivateImage } from '@/lib/images';

/** Suggested localities shown at once; the field still takes any name. */
const LOCALITY_SUGGESTIONS = 8;

export interface LocationProps extends FieldsProps {
  isLooking: boolean;
  localities: readonly string[];
  failure: string;
  onRetry?: () => void;
  cover: PrivateImage | null;
}

/** The pincode and locality (mobile posting M1), then the optional rest; the wizard looks the pincode up. */
export function LocationFields({ draft, errors, update, isLooking, localities, failure, onRetry, cover }: LocationProps) {
  const c = useColors();
  const typed = draft.locality.trim().toLowerCase();
  // One of the area's own names is shown ticked among the rest; anything else narrows them.
  const isKnown = localities.some((name) => name.toLowerCase() === typed);
  const matches = localities.filter((name) => isKnown || name.toLowerCase().includes(typed));
  const picked = matches.filter((name) => name.toLowerCase() === typed);
  const suggestions = [...picked, ...matches.filter((name) => !picked.includes(name))].slice(0, LOCALITY_SUGGESTIONS);
  const found = isLooking ? 'Finding your area…' : draft.city ? `${draft.city}, ${draft.state}` : 'We fill in the city and state from it.';
  const pincodeError = failure || errors.pincode;

  return (
    <>
      <Block>
        <View style={styles.pincode}>
          <Field
            label="Pincode"
            keyboardType="number-pad"
            value={draft.pincode}
            onChangeText={(text) => update(pincodePatch(text))}
            placeholder="580020"
            maxLength={6}
            textContentType="postalCode"
            autoComplete="postal-code"
          />
          <View style={styles.found}>
            {draft.city && !isLooking ? <Icon name="check" size={18} color={c.good} /> : null}
            {/* Always mounted, so a screen reader hears the city when it arrives. */}
            <Text style={[draft.city && !isLooking ? textStyles.captionStrong : textStyles.caption, styles.words, { color: draft.city && !isLooking ? c.good : c.muted }]} accessibilityLiveRegion="polite">
              {found}
            </Text>
          </View>
          <FieldError message={pincodeError} isLive={failure !== ''} />
          {onRetry ? <Button label="Check again" variant="secondary" onPress={onRetry} /> : null}
        </View>
        <Field label="Area" value={draft.locality} onChangeText={(locality) => update({ locality })} placeholder="e.g. Vidyanagar" maxLength={160} error={errors.locality} />
        {suggestions.length > 0 ? (
          <View style={styles.areas}>
            <Text style={[textStyles.caption, { color: c.muted }]}>Areas in {draft.pincode}</Text>
            <View style={styles.suggestions} accessibilityRole="radiogroup" accessibilityLabel={`Areas in ${draft.pincode}`}>
              {suggestions.map((name) => (
                <Chip key={name} role="radio" label={name} isSelected={name.toLowerCase() === typed} onPress={() => update({ locality: name })} />
              ))}
            </View>
          </View>
        ) : null}
      </Block>
      <MoreLocation draft={draft} errors={errors} update={update} cover={cover} />
    </>
  );
}

const styles = StyleSheet.create({
  pincode: { gap: 8 },
  found: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  words: { flex: 1 },
  areas: { gap: 8 },
  suggestions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
