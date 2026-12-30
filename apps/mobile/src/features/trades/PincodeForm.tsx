import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useLocation } from '@/features/location/locationStore';
import { TextLink } from '@/features/ui/TextLink';
import { radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { areaNote, pincodeWhy } from './providerSearch';
import type { DirectoryArea } from './useDirectoryArea';

interface PincodeFormProps {
  area: DirectoryArea;
  /** Left out where a "Show all areas" button already stands above the box. */
  hasAllLink?: boolean;
}

/** "Your pincode" on a trade's page: the box with Show in it, and the way to every area. */
export function PincodeForm({ area, hasAllLink = true }: PincodeFormProps) {
  // Starts again when the pincode changes elsewhere, so the box never shows an old one.
  return <Fields key={area.pincode ?? ''} area={area} hasAllLink={hasAllLink} />;
}

function Fields({ area, hasAllLink }: Required<PincodeFormProps>) {
  const c = useColors();
  const { setPincode } = useLocation();
  const [draft, setDraft] = useState(area.pincode ?? '');
  const [isFocused, setFocused] = useState(false);
  const why = pincodeWhy(draft);
  const isReady = why === '';

  const show = () => {
    if (!isReady) return;
    setPincode(draft);
    area.setAll(false);
  };

  return (
    <View>
      <Text style={[textStyles.labelSmall, styles.label, { color: c.ink }]}>Your pincode</Text>
      <View
        style={[
          styles.box,
          { backgroundColor: c.page, borderColor: c.controlLine },
          isFocused && [styles.focused, { outlineColor: c.ink }],
        ]}
      >
        <TextInput
          value={draft}
          onChangeText={(text) => setDraft(text.replace(/\D/g, '').slice(0, 6))}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onSubmitEditing={show}
          inputMode="numeric"
          maxLength={6}
          cursorColor={c.ink}
          accessibilityLabel="Your pincode"
          style={[textStyles.input, styles.input, { color: c.ink }]}
        />
        <Pressable
          onPress={show}
          disabled={!isReady}
          accessibilityRole="button"
          accessibilityLabel="Show businesses near this pincode"
          accessibilityHint={why || undefined}
          accessibilityState={{ disabled: !isReady }}
          style={({ pressed }) => [
            styles.show,
            { backgroundColor: c.tint },
            pressed && styles.pressed,
          ]}
        >
          <Text style={[textStyles.buttonSmall, { color: c.ink }]}>Show</Text>
        </Pressable>
      </View>
      {why ? <Text style={[textStyles.note, styles.note, { color: c.muted }]}>{why}</Text> : null}
      {area.hasFailed && !area.isAll ? (
        <Text style={[textStyles.note, styles.note, { color: c.muted }]}>
          {areaNote({ ...area, isListed: true })}
        </Text>
      ) : null}
      {area.canRetry && !area.isAll ? (
        <TextLink label="Look up my pincode again" onPress={() => void area.retry()} />
      ) : null}
      {area.isAll ? <TextLink label="Show my district" onPress={() => area.setAll(false)} /> : null}
      {hasAllLink && !area.isAll && area.district !== null ? (
        <TextLink label="Show all areas" onPress={() => area.setAll(true)} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  label: { marginBottom: 8 },
  box: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingLeft: 16,
    paddingRight: 6,
    borderWidth: 1.5,
    borderRadius: radius.control,
    borderCurve: 'continuous',
  },
  focused: { outlineWidth: 3, outlineOffset: 3 },
  input: { flex: 1, minWidth: 0, minHeight: 52, paddingVertical: 0, paddingHorizontal: 0 },
  show: {
    minHeight: 48,
    minWidth: 48,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 16,
    borderRadius: radius.pill,
    borderCurve: 'continuous',
  },
  note: { marginTop: 8 },
  pressed: { opacity: 0.75 },
});
