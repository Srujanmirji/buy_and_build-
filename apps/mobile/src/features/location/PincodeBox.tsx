import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { minTouch, radius, textStyles } from '@/lib/theme';
import { useColors } from '@/lib/useColors';
import { useLocation } from './locationStore';

/** Six digits and their spacing at normal text size. */
const INPUT_WIDTH = 110;

/** The buyer's pincode, shown and changed in place, with what it decides on this screen (`note`). */
export function PincodeBox({ label, inputLabel, note }: { label: string; inputLabel: string; note: string }) {
  const { pincode, setPincode } = useLocation();
  const { fontScale } = useWindowDimensions();
  const c = useColors();
  const [draft, setDraft] = useState(pincode ?? '');

  const isReady = /^[1-9][0-9]{5}$/.test(draft);

  return (
    <View style={[styles.box, { backgroundColor: c.page, borderColor: c.line }]}>
      {/* With large text the input moves to its own line rather than hiding half the pincode. */}
      <View style={styles.row}>
        <Text style={[textStyles.labelSmall, { color: c.ink }]}>{label}</Text>
        <TextInput
          style={[
            textStyles.body,
            styles.input,
            { minWidth: INPUT_WIDTH * fontScale, color: c.ink, backgroundColor: c.surface, borderColor: c.controlLine },
          ]}
          value={draft}
          onChangeText={(text) => setDraft(text.replace(/\D/g, '').slice(0, 6))}
          onBlur={() => isReady && setPincode(draft)}
          placeholderTextColor={c.muted}
          placeholder="580020"
          keyboardType="number-pad"
          maxLength={6}
          accessibilityLabel={inputLabel}
        />
        <Pressable
          onPress={() => setPincode(isReady ? draft : null)}
          disabled={!isReady && pincode === null}
          accessibilityRole="button"
          style={({ pressed }) => [styles.action, pressed && styles.pressed]}
        >
          <Text style={[textStyles.labelSmall, { color: c.ink }]}>{isReady ? 'Show' : 'Clear'}</Text>
        </Pressable>
      </View>
      <Text style={[textStyles.caption, { color: c.muted }]}>{note}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    borderWidth: 1,
    borderRadius: radius.card,
    borderCurve: 'continuous',
    padding: 16,
    gap: 8,
  },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12 },
  input: {
    flex: 1,
    minHeight: minTouch,
    borderWidth: 1.5,
    borderRadius: radius.control,
    borderCurve: 'continuous',
    paddingHorizontal: 16,
    paddingVertical: 8,
    letterSpacing: 2,
  },
  action: { minHeight: minTouch, minWidth: minTouch, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.75 },
});
